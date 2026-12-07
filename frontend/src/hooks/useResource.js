import { useEffect, useState } from 'react';
import { request } from '../api/client';

export function useResource(path, { refreshMs } = {}) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const data = await request(path, { signal: controller.signal });
        if (!controller.signal.aborted) setResult({ path, data });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult((previous) => ({
            path,
            data: previous?.path === path ? previous.data : undefined,
            error: error.message,
          }));
        }
      }
    }

    load();
    return () => controller.abort();
  }, [path, revision]);

  useEffect(() => {
    if (!refreshMs) return;
    const interval = setInterval(() => setRevision((value) => value + 1), refreshMs);
    return () => clearInterval(interval);
  }, [refreshMs]);

  return {
    ...(result?.path === path ? result : { loading: true }),
    reload: () => setRevision((value) => value + 1),
  };
}
