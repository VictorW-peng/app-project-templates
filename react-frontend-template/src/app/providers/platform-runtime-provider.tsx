import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';

import type { PlatformRuntime, PlatformSnapshot } from '../../platform/messaging/platform-runtime';

const PlatformRuntimeContext = createContext<PlatformRuntime | null>(null);
const PlatformSnapshotContext = createContext<PlatformSnapshot | null>(null);

export function PlatformRuntimeProvider({
  platform,
  children,
}: {
  platform: PlatformRuntime;
  children: ReactNode;
}) {
  const snapshot = useSyncExternalStore(platform.subscribe, platform.getSnapshot, platform.getSnapshot);

  return (
    <PlatformRuntimeContext value={platform}>
      <PlatformSnapshotContext value={snapshot}>{children}</PlatformSnapshotContext>
    </PlatformRuntimeContext>
  );
}

export function usePlatformRuntime(): PlatformRuntime {
  const platform = useContext(PlatformRuntimeContext);

  if (!platform) {
    throw new Error('usePlatformRuntime must be used inside PlatformRuntimeProvider');
  }

  return platform;
}

export function usePlatformSnapshot(): PlatformSnapshot {
  const snapshot = useContext(PlatformSnapshotContext);

  if (!snapshot) {
    throw new Error('usePlatformSnapshot must be used inside PlatformRuntimeProvider');
  }

  return snapshot;
}

export function useOptionalPlatformSnapshot(): PlatformSnapshot | null {
  return useContext(PlatformSnapshotContext);
}
