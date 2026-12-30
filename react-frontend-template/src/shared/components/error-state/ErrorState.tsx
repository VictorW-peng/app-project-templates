import { Button, StateView } from '../../ui';

export function ErrorState({
  title,
  message,
  onRetry,
}: {
  title: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <StateView
      kind="error"
      title={title}
      description={message}
      action={onRetry ? <Button onClick={onRetry}>重新加载</Button> : undefined}
    />
  );
}
