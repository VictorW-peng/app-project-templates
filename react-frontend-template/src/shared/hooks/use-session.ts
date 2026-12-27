import { useSyncExternalStore } from 'react';
import { useAppRuntime } from './use-app-runtime';

const empty = () => undefined;
const noop = () => empty;
export function useSession() {
  const {
    auth: { session },
  } = useAppRuntime();
  return useSyncExternalStore(session?.subscribe ?? noop, session?.getSnapshot ?? empty);
}
