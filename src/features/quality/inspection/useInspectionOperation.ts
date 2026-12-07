import { useRef, useState } from 'react';

export function useInspectionOperation(busy: boolean) {
  const [operation, setOperation] = useState(false);
  const operationRef = useRef(false);
  const [message, setMessage] = useState('');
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
    message,
    setMessage,
    perform,
  };
}
