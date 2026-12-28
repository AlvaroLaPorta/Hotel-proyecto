import { useEffect, useState } from 'react';
import { request } from '../api/client';

export function useResource(path, { refreshMs, timeoutMs, validate } = {}) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    const signal = timeoutMs
      ? AbortSignal.any([controller.signal, AbortSignal.timeout(timeoutMs)])
      : controller.signal;

    async function load() {
      try {
        const data = await request(path, { signal });
        if (validate && !validate(data)) throw new Error('El servidor devolvió una respuesta inesperada.');
        if (!controller.signal.aborted) setResult({ path, revision, data, updatedAt: new Date() });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult((previous) => ({
            ...(previous?.path === path ? previous : undefined),
            path,
            revision,
            error: error.message,
          }));
        }
      }
    }

    load();
    const refresh = refreshMs ? setTimeout(() => setRevision((value) => value + 1), refreshMs) : undefined;
    return () => {
      clearTimeout(refresh);
      controller.abort();
    };
  }, [path, revision, refreshMs, timeoutMs, validate]);

  const current = result?.path === path ? result : null;
  return {
    ...(current ?? { loading: true }),
    pending: current?.revision !== revision,
    reload: () => setRevision((value) => value + 1),
  };
}
