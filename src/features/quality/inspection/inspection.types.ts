import type { ChecklistSection } from '../../../domain/quality/catalogue';
import type {
  Assessment,
  CriterionId,
  Inspection,
  InspectionDecision,
  InspectionFields,
  PhotoEvidence,
} from '../../../domain/quality/types';
import type { Draft, DraftChange } from './draft';
import type { Step } from './stages';

type PerformInspectionOperation = (
  action: () => Promise<void>,
) => Promise<void>;
type CaptureEvidence = (category: CriterionId, caption: string) => void;

interface InspectionStageProps {
  item: Inspection;
  editable: boolean;
  locked: boolean;
}

interface EvidenceStageProps extends InspectionStageProps {
  stale: boolean;
  photograph: CaptureEvidence;
  removePhoto: (photo: PhotoEvidence) => void;
}

export interface InspectionFilesOptions
  extends Pick<EvidenceStageProps, 'item' | 'stale' | 'editable'> {
  perform: PerformInspectionOperation;
  patchInspection: (patch: Partial<InspectionFields>) => Promise<boolean>;
  setMessage: (message: string) => void;
}

export interface InspectionEditorProps {
  inspection: Inspection;
  onBack: () => void;
  onDirty: (value: boolean) => void;
}

export interface DataStageProps extends EvidenceStageProps {
  draft: Draft;
  set: DraftChange;
  wide: boolean;
  scan: string;
  updateScan: (value: string) => void;
  applyScan: () => void;
  calendar: () => void;
  profileDetails: boolean;
  toggleProfileDetails: () => void;
}

export interface ChecksStageProps extends EvidenceStageProps {
  checkSection: ChecklistSection;
  setCheckSection: (section: ChecklistSection) => void;
  assess: (
    criterion: CriterionId,
    verdict: Exclude<Assessment['verdict'], 'pending'>,
  ) => void;
  openCriterion: (criterion: CriterionId) => void;
}

export interface PhotosStageProps extends EvidenceStageProps {
  category: CriterionId;
  openCategoryPicker: () => void;
  caption: string;
  setCaption: (value: string) => void;
}

export interface DecisionStageProps extends InspectionStageProps {
  done: number;
  conclusion: string;
  changeConclusion: (value: string) => void;
  issues: string[];
  dirty: boolean;
  hasPendingInput: boolean;
  pdf: boolean;
  reportDetails: boolean;
  toggleReportDetails: () => void;
}

export interface InspectionFooterProps {
  step: Step;
  editable: boolean;
  locked: boolean;
  dirty: boolean;
  done: number;
  stale: boolean;
  photoCount: number;
  unsaved: boolean;
  issueCount: number;
  pdf: boolean;
  save: () => void;
  changeStep: (step: Step) => void;
  photograph: () => void;
  sign: (decision: InspectionDecision) => void;
  openReport: () => void;
  printReport: () => void;
  shareReport: () => void;
  exportPdf: () => void;
}

export interface InspectionHeaderProps extends InspectionStageProps {
  material: string;
  quantity: number;
  onBack: () => void;
}

export interface PhotoCategoryDialogProps {
  category: CriterionId;
  wide: boolean;
  onSelect: (criterion: CriterionId) => void;
  onClose: () => void;
}

export interface SamplePassportProps {
  item: Inspection;
  material: string;
}

export interface InspectionStepsProps {
  active: Step;
  completed: Record<Step, boolean>;
  wide: boolean;
  locked: boolean;
  onChange: (step: Step) => void;
}
