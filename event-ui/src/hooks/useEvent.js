import { useEffect, useState } from 'react';
import { getEvent } from '../api/api.js';

export default function useEvent(eventId) {
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(Boolean(eventId));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!eventId) {
      setEvent(null);
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getEvent(eventId, { signal: controller.signal })
      .then(setEvent)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [eventId]);

  return { event, loading, error };
}
