import { Component, type ReactNode } from 'react';

import type { ErrorCoordinator } from '../../../platform/errors/error-coordinator';
import { ErrorState } from '../error-state/ErrorState';

export class GlobalErrorBoundary extends Component<
  { coordinator: ErrorCoordinator; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.coordinator.handle(error, 'react');
  }

  render() {
    if (this.state.failed) {
      return <ErrorState title="页面运行异常" message="请刷新页面；如果问题持续，请联系管理员。" />;
    }
    return this.props.children;
  }
}
