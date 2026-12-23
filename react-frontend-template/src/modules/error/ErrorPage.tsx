import { ErrorState } from '../../shared/components/error-state/ErrorState';

export function ErrorPage({ title, message }: { title: string; message?: string }) {
  return <ErrorState title={title} message={message} />;
}
