import { useRef, useState } from 'react';

export function useAction() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action, onError) {
    if (pending.current) return null;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      return await action();
    } catch (error) {
      setError(error.message);
      onError?.(error);
      return null;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return { run, busy, error, clearError: () => setError('') };
}
