import { StateView } from '../../shared/ui';

export function ErrorPage({ title, message }: { title: string; message?: string }) {
  return <StateView kind="error" title={title} description={message} />;
}
