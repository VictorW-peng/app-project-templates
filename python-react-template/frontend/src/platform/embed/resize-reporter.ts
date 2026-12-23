import { createAppMessage } from '../messaging/platform-message-schema';

export function reportReady({
  parent,
  targetOrigin,
  appId,
}: {
  parent: Pick<Window, 'postMessage'>;
  targetOrigin: string;
  appId: string;
}): void {
  parent.postMessage(createAppMessage({ type: 'app:ready', payload: { appId } }), targetOrigin);
}

export function reportResize({
  parent,
  targetOrigin,
  height,
}: {
  parent: Pick<Window, 'postMessage'>;
  targetOrigin: string;
  height: number;
}): void {
  parent.postMessage(createAppMessage({ type: 'app:resize', payload: { height } }), targetOrigin);
}

export function reportAppError({
  parent,
  targetOrigin,
  payload,
}: {
  parent: Pick<Window, 'postMessage'>;
  targetOrigin: string;
  payload: Extract<ReturnType<typeof createAppMessage>, { type: 'app:error' }>['payload'];
}): void {
  parent.postMessage(createAppMessage({ type: 'app:error', payload }), targetOrigin);
}
