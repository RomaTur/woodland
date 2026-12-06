import { useCallback, useRef, useState } from 'react';

type InspectionFeedback = {
  kind: 'message' | 'saving' | 'saved';
  text: string;
};

export function useInspectionOperation(busy: boolean) {
  const [operation, setOperation] = useState(false);
  const operationRef = useRef(false);
  const [feedback, setFeedback] = useState<InspectionFeedback>({
    kind: 'message',
    text: '',
  });
  const setMessage = useCallback((text: string) => {
    setFeedback({ kind: 'message', text });
  }, []);
  async function perform(action: () => Promise<void>) {
    if (busy || operationRef.current) return;
    operationRef.current = true;
    setOperation(true);
    setMessage('');
    try {
      await action();
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : 'Не удалось выполнить действие. Повторите попытку.',
      );
    } finally {
      operationRef.current = false;
      setOperation(false);
    }
  }
  return {
    locked: busy || operation,
    operationRef,
    feedback,
    setFeedback,
    setMessage,
    perform,
  };
}
