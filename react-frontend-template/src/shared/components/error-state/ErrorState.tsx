import { ExclamationCircleOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import './error-state.css';

export function ErrorState({ title, message, onRetry }: { title: string; message?: string; onRetry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <ExclamationCircleOutlined className="error-state__icon" aria-hidden="true" />
      <strong>{title}</strong>
      {message ? <p>{message}</p> : null}
      {onRetry ? <Button onClick={onRetry}>重新加载</Button> : null}
    </div>
  );
}
