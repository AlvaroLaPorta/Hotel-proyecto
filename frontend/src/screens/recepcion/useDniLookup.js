import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { normalizeDni } from '../../utils/dni';

export function useDniLookup(value, exactDni) {
  const dni = normalizeDni(value);
  const exact = dni === exactDni || !/^\d+$/u.test(dni);
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!dni) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const key = { dni, exact, revision };
      try {
        const response = exact
          ? await api.findGuest(dni, controller.signal)
          : await api.searchGuestsByDni(dni, controller.signal);
        const only = response.total === 1 ? response.clientes[0] : null;
        const guest = response.cliente ?? (normalizeDni(only?.dni) === dni ? only : null);
        if (!controller.signal.aborted) setResult({
          ...key, guest, matches: guest ? [] : response.clientes ?? [], total: response.total ?? 0,
        });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ ...key, error: error.message });
      }
    }, exact ? 0 : 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [dni, exact, revision]);

  const current = result?.dni === dni && result.exact === exact && result.revision === revision ? result : null;
  return { result: current, pending: Boolean(dni && !current), retry: () => setRevision((value) => value + 1) };
}
