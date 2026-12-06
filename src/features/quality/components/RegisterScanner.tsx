import React, { useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { KeyboardScanner } from '../../../device/scanner';
import { Button, Field, palette, styles } from '../../../shared/ui';
import type { SubjectKind } from '../register';
import type {
  RegisterScanActions,
  RegisterScanMatch,
  RegisterScanResult,
} from '../registerScan';

type OtherDocument = {
  type: 'other';
  code: string;
  subject: RegisterScanMatch;
};

type Feedback =
  | Exclude<RegisterScanResult, { type: 'found' }>
  | OtherDocument
  | { type: 'invalid' | 'changed' };

interface RegisterScannerProps {
  expectedKind?: SubjectKind;
  disabled: boolean;
  actions: RegisterScanActions;
}

export function RegisterScanner({
  expectedKind,
  disabled,
  actions,
}: RegisterScannerProps) {
  const [visible, setVisible] = useState(false);
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState<Feedback>();

  const close = () => {
    Keyboard.dismiss();
    setInput('');
    setFeedback(undefined);
    setVisible(false);
  };
  const open = (subject: RegisterScanMatch) => {
    close();
    actions.open(subject);
  };
  const submit = (value: string) => {
    if (disabled || !value.trim()) return;
    setInput('');
    const code = readFrame(value);
    const result = code ? actions.lookup(code) : ({ type: 'invalid' } as const);
    if (result.type !== 'found') {
      setFeedback(result);
    } else if (expectedKind && result.subject.kind !== expectedKind) {
      setFeedback({ type: 'other', code, subject: result.subject });
    } else {
      open(result.subject);
    }
  };
  const confirm = ({ code, subject }: OtherDocument) => {
    if (disabled) return;
    const result = actions.lookup(code);
    if (result.type !== 'found') {
      setFeedback(result);
    } else if (
      result.subject.kind !== subject.kind ||
      result.subject.key !== subject.key
    ) {
      setFeedback({ type: 'changed' });
    } else {
      open(subject);
    }
  };

  return (
    <>
      <Button
        secondary
        testID="quality-scan-open"
        disabled={disabled}
        onPress={() => setVisible(true)}
      >
        Сканировать
      </Button>
      {visible && (
        <Modal transparent animationType="fade" onRequestClose={close}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={layout.overlay}
          >
            <View style={layout.dialog} accessibilityViewIsModal>
              <ScrollView
                contentContainerStyle={layout.content}
                keyboardShouldPersistTaps="handled"
              >
                <Text accessibilityRole="header" style={styles.heading}>
                  Поиск по скану
                </Text>
                <Field
                  testID="quality-scan-input"
                  label="Код партии, артикул или номер заказа"
                  value={input}
                  autoFocus
                  autoCorrect={false}
                  autoCapitalize="none"
                  editable={!disabled}
                  returnKeyType="search"
                  submitBehavior="submit"
                  onChangeText={value => {
                    if (/[\r\n]$/.test(value)) submit(value);
                    else {
                      setInput(value);
                      setFeedback(undefined);
                    }
                  }}
                  onSubmitEditing={event => submit(event.nativeEvent.text)}
                />
                {feedback && (
                  <Text
                    testID="quality-scan-feedback"
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                    style={
                      feedback.type === 'other' ? styles.text : layout.error
                    }
                  >
                    {feedbackMessage(feedback)}
                  </Text>
                )}
                <View style={layout.actions}>
                  <Button secondary testID="quality-scan-close" onPress={close}>
                    Закрыть
                  </Button>
                  {feedback?.type === 'other' ? (
                    <Button
                      testID="quality-scan-open-match"
                      disabled={disabled}
                      onPress={() => confirm(feedback)}
                    >
                      {feedback.subject.kind === 'lot'
                        ? 'Открыть партию'
                        : 'Открыть заказ'}
                    </Button>
                  ) : (
                    <Button
                      testID="quality-scan-submit"
                      disabled={disabled || !input.trim()}
                      onPress={() => submit(input)}
                    >
                      Найти
                    </Button>
                  )}
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </>
  );
}

function readFrame(value: string): string {
  const input = value.replace(/[\r\n]+$/, '');
  if (/[\r\n]/.test(input)) return '';

  const scanner = new KeyboardScanner();
  let code = '';
  scanner.subscribe(frame => {
    code = frame;
  });
  scanner.feed(input + '\r');
  return code;
}

function feedbackMessage(feedback: Feedback): string {
  switch (feedback.type) {
    case 'other':
      return feedback.subject.kind === 'lot'
        ? 'Код относится к партии. Открыть карточку партии?'
        : 'Код относится к заказу. Открыть карточку заказа?';
    case 'unavailable':
      return feedback.kind === 'lot'
        ? 'Партия найдена, но в ней нет остатка для осмотра.'
        : 'Заказ уже отгружен. Сохранённые осмотры доступны в истории.';
    case 'ambiguous':
      return 'Код подходит к нескольким документам. Считайте код с бирки партии или найдите документ в журнале.';
    case 'unknown':
      return 'Документ с таким кодом не найден. Проверьте код и повторите поиск.';
    case 'invalid':
      return 'Некорректный формат кода. Считайте один код или введите его вручную.';
    case 'changed':
      return 'Документ по этому коду изменился. Считайте код ещё раз.';
  }
}

const layout = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: palette.scrim,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dialog: {
    width: '100%',
    maxWidth: 480,
    flexShrink: 1,
    backgroundColor: palette.white,
    borderRadius: 8,
  },
  content: { padding: 24, gap: 12 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
  },
  error: { ...styles.text, color: palette.danger },
});
