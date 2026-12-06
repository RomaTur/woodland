import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler } from 'react-native';
import { useWarehouse } from '../../../state/warehouse/useWarehouse';
import { device } from '../../../device/native';
import { KeyboardScanner } from '../../../device/scanner';
import { CRITERIA } from '../../../domain/quality/catalogue';
import {
  subjectFingerprint,
  subjectQuantity,
} from '../../../domain/quality/subject';
import {
  inspectionDataIssues,
  inspectionIssues,
} from '../../../domain/quality/eligibility';
import type {
  Assessment,
  CriterionId,
  InspectionFields,
  InspectionDecision,
} from '../../../domain/quality/types';
import { draftPatch, toDraft, type Draft, type DraftChange } from './draft';
import { stages, type Step } from './stages';
import type { InspectionEditorProps } from './inspection.types';
import { useInspectionFiles } from './useInspectionFiles';
import { useInspectionOperation } from './useInspectionOperation';

export function useInspectionEditor({
  inspection: item,
  onBack,
  onDirty,
}: InspectionEditorProps) {
  const { state, run, busy } = useWarehouse();
  const [step, setStep] = useState<Step>(
    item.status === 'draft' ? 'data' : 'decision',
  );
  const [draft, setDraft] = useState<Draft>(() => toDraft(item));
  const [modal, setModal] = useState<CriterionId | null>(null);
  const [proposedVerdict, setProposedVerdict] = useState<'fail' | undefined>();
  const [scan, setScan] = useState('');
  const { locked, operationRef, feedback, setFeedback, setMessage, perform } =
    useInspectionOperation(busy);
  const editable = item.status === 'draft';
  const stale =
    item.subjectFingerprint !==
    subjectFingerprint(state, item.subjectKind, item.subjectKey);
  const patchInspection = (patch: Partial<InspectionFields>) =>
    run({ type: 'quality.update', inspectionKey: item.key, patch });
  const files = useInspectionFiles({
    item,
    stale,
    editable,
    perform,
    patchInspection,
    setMessage,
  });
  const scanner = useMemo(() => new KeyboardScanner(), []);
  const { setCaption } = files;
  useEffect(
    () =>
      scanner.subscribe(code => {
        setDraft(current => ({ ...current, marking: code }));
        setScan('');
        setMessage('Маркировка добавлена. Сохраните данные.');
      }),
    [scanner, setMessage],
  );
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(item));
  const unsaved = dirty || !!scan.trim() || !!files.caption.trim();
  useEffect(() => {
    onDirty(unsaved);
    return () => onDirty(false);
  }, [unsaved, onDirty]);
  const done = CRITERIA.filter(
    c => item.checks[c.id].verdict !== 'pending',
  ).length;
  const issues = inspectionIssues(item);
  const completeStages = {
    data: !stale && inspectionDataIssues(item).length === 0,
    checks: done === CRITERIA.length,
    photos: item.photos.length > 0,
    decision: !editable,
  };
  const material =
    (item.subjectKind === 'job'
      ? state.jobs.find(job => job.key === item.subjectKey)?.lines[0]?.label
      : state.stock.find(lot => lot.key === item.subjectKey)?.label) ||
    item.title;
  const set: DraftChange = key => (value: string) =>
    setDraft(current => ({ ...current, [key]: value }));

  const leave = useCallback(
    (action: () => void) => {
      if (busy || operationRef.current) return;
      if (!unsaved) return action();
      Alert.alert('Несохранённые данные', 'Выйти без сохранения изменений?', [
        { text: 'Остаться', style: 'cancel' },
        {
          text: 'Не сохранять',
          style: 'destructive',
          onPress: () => {
            setDraft(toDraft(item));
            setScan('');
            setCaption('');
            action();
          },
        },
      ]);
    },
    [busy, unsaved, item, operationRef, setCaption],
  );
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (busy || operationRef.current || modal || files.categoryPicker)
          return true;
        const previous = stages[stages.findIndex(([key]) => key === step) - 1];
        leave(previous ? () => setStep(previous[0]) : onBack);
        return true;
      },
    );
    return () => subscription.remove();
  }, [busy, files.categoryPicker, leave, modal, onBack, operationRef, step]);

  const save = () =>
    perform(async () => {
      const patch = draftPatch(draft);
      setFeedback({ kind: 'saving', text: 'Сохраняем данные…' });
      if (await patchInspection(patch)) {
        setDraft(toDraft({ ...item, ...patch }));
        setFeedback({ kind: 'saved', text: 'Данные сохранены на планшете.' });
      } else setMessage('');
    });
  const changeStep = (value: Step) => {
    if (locked || operationRef.current) return;
    if (!dirty) {
      setStep(value);
      setMessage('');
    } else setMessage('Сохраните данные перед переходом к другому шагу.');
  };
  const assess = (id: CriterionId, verdict: 'pass' | 'fail') => {
    if (verdict === 'fail') {
      setProposedVerdict('fail');
      setModal(id);
      return;
    }
    const current = item.checks[id];
    if (current.reasons.length || current.comment.trim()) {
      setProposedVerdict(undefined);
      setModal(id);
      return;
    }
    return perform(async () => {
      await patchInspection({
        checks: { ...item.checks, [id]: { ...current, verdict } },
      });
    });
  };
  const calendar = () =>
    perform(async () => {
      const date = await device.pickDate(
        draft.processedOn || new Date().toISOString().slice(0, 10),
      );
      if (date) setDraft(current => ({ ...current, processedOn: date }));
    });
  const sign = (decision: InspectionDecision) =>
    perform(async () => {
      if (
        unsaved ||
        stale ||
        !editable ||
        (decision === 'released' && issues.length)
      )
        return;
      if (
        await run({ type: 'quality.sign', inspectionKey: item.key, decision })
      ) {
        setMessage(
          decision === 'released'
            ? 'Допуск подписан.'
            : 'Задержка подписана. Отгрузка заблокирована.',
        );
      }
    });

  const applyScan = () => scanner.feed(scan + '\r\n');
  const updateScan = (value: string) => {
    if (/[\r\n]/.test(value)) scanner.feed(value);
    else setScan(value);
  };
  const openCriterion = (id: CriterionId) => {
    setProposedVerdict(undefined);
    setModal(id);
  };
  const saveCriterion = (value: Assessment) => {
    if (!modal) return Promise.resolve(false);
    return patchInspection({ checks: { ...item.checks, [modal]: value } });
  };
  const criterion = modal
    ? {
        id: modal,
        value: proposedVerdict
          ? { ...item.checks[modal], verdict: proposedVerdict }
          : item.checks[modal],
      }
    : undefined;
  return {
    step,
    changeStep,
    draft,
    set,
    locked,
    editable,
    stale,
    done,
    issues,
    completeStages,
    material,
    quantity: subjectQuantity(state, item.subjectKind, item.subjectKey),
    feedback,
    dirty,
    unsaved,
    save,
    ...files,
    assess,
    calendar,
    sign,
    leave: () => leave(onBack),
    scan,
    updateScan,
    applyScan,
    criterion,
    openCriterion,
    saveCriterion,
    closeCriterion: () => setModal(null),
  };
}
