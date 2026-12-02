import { useEffect, useMemo, useState } from 'react';
import { listEvents } from '../api/api.js';

export default function useEvents(criteria) {
  const query = useMemo(() => {
    const parameters = new URLSearchParams();
    for (const [key, value] of Object.entries(criteria)) {
      if (value !== undefined && value !== null && value !== '') {
        parameters.set(key, String(value));
      }
    }
    return parameters.toString();
  }, [criteria]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const filters = Object.fromEntries(new URLSearchParams(query));
    listEvents(filters, { signal: controller.signal })
      .then((result) => setEvents(result.events))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [query]);

  return { events, loading, error };
}
