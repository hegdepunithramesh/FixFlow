import { useCallback, useState } from 'react';

export function useAsyncAction() {
  const [state, setState] = useState('idle');
  const [error, setError] = useState(null);

  const run = useCallback(async (action) => {
    setState('loading');
    setError(null);
    try {
      const result = await action();
      setState('ready');
      return result;
    } catch (apiError) {
      setError(apiError);
      setState('error');
      throw apiError;
    }
  }, []);

  const reset = useCallback(() => {
    setState('idle');
    setError(null);
  }, []);

  return { state, error, run, reset };
}
