import { ErrorState } from '../../shared/components/error-state/ErrorState';
import './error.css';

export function ErrorPage({ title, message }: { title: string; message?: string }) {
  return <main className="error-page"><ErrorState title={title} message={message} /></main>;
}
