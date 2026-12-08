import { useEffect, useState } from 'react';
import { device } from '../../device/native';
import type { InspectorIdentity } from '../../device/types';

export function useInspectorSession() {
  const [known, setKnown] = useState<InspectorIdentity | null>(null);
  const [session, setSession] = useState<InspectorIdentity | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    device
      .getIdentity()
      .then(value => {
        if (active) {
          setKnown(value);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setError(
            'Не удалось прочитать локальный профиль. Перезапустите приложение.',
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  async function submit() {
    if (busy) return;
    if (!/^\d{6}$/.test(pin)) {
      setError('Введите PIN из шести цифр.');
      return;
    }
    if (
      !known &&
      (name.trim().length < 2 || name.trim().length > 80 || pin !== confirm)
    ) {
      setError('Укажите имя (2–80 символов) и повторите PIN.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const identity = known
        ? await device.unlock(pin)
        : await device.createIdentity(name.trim(), pin);
      setKnown(identity);
      setSession(identity);
      setPin('');
      setConfirm('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось открыть профиль');
      setPin('');
      setConfirm('');
    } finally {
      setBusy(false);
    }
  }

  async function lock() {
    await device.lock();
    setSession(null);
    setPin('');
    setConfirm('');
  }

  return {
    known,
    session,
    loading,
    name,
    setName,
    pin,
    setPin,
    confirm,
    setConfirm,
    busy,
    error,
    submit,
    lock,
  };
}
