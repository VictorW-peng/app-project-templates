import { useEffect } from 'react';

import { activeModules } from './registry';
import { useAppRuntime } from '../providers/app-runtime-provider';

/**
 * 把注册表模块的身份监听接到基座身份事件上；基座层不感知任何具体模块。
 */
export function ModuleIdentityBridge() {
  const runtime = useAppRuntime();

  useEffect(() => {
    const unsubscribe = activeModules
      .filter((module) => module.onIdentityChange)
      .map((module) => runtime.auth.subscribe(module.onIdentityChange!));
    return () => unsubscribe.forEach((dispose) => dispose());
  }, [runtime]);

  return null;
}
