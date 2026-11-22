import { startTransition, useActionState, useEffect, useState, useSyncExternalStore } from 'react';
import { errorMessage } from '@/services/store';
import { toast } from '@/shared/components/toast';

export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const readRoute = () => window.location.hash.replace(/^#\/?/, '') || 'dashboard';

export function useRoute(): string {
  return useSyncExternalStore((listener) => {
    window.addEventListener('hashchange', listener);
    return () => window.removeEventListener('hashchange', listener);
  }, readRoute);
}

export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('eisss.theme', next ? 'dark' : 'light');
    } catch {
      // Storage can be blocked; the theme still applies for this visit.
    }
    setDark(next);
  };
  return { dark, toggle };
}

interface AsyncAction<P> {
  run: (payload: P) => void;
  pending: boolean;
  error: string | null;
}

/**
 * `useActionState` for service calls: tracks pending, keeps the last error for
 * inline display and toasts the outcome. Return a string to toast success.
 */
export function useServiceAction<P = void>(
  action: (payload: P) => Promise<string | void>,
  { toastErrors = true }: { toastErrors?: boolean } = {},
): AsyncAction<P> {
  const [error, dispatch, pending] = useActionState<string | null, P>(async (_previous, payload) => {
    try {
      const message = await action(payload as P);
      if (message) toast(message);
      return null;
    } catch (cause) {
      const message = errorMessage(cause);
      if (toastErrors) toast(message, 'error');
      return message;
    }
  }, null);
  return { run: (payload) => startTransition(() => dispatch(payload)), pending, error };
}
