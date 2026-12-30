import { Modal } from 'antd';
import { RefreshCw } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useBlocker } from 'react-router';
import { pageSize } from '../../api/application-response';
import { PageHeader } from '../../blocks';
import { Button } from '../../ui';
import './management.css';

export function PageHeading({
  title,
  description,
  refresh,
  loading,
  children,
}: {
  title: string;
  description: string;
  refresh: () => void;
  loading: boolean;
  children?: ReactNode;
}) {
  return (
    <PageHeader
      title={title}
      description={description}
      actions={
        <>
          <Button
            variant="secondary"
            loading={loading}
            icon={<RefreshCw size={14} />}
            onClick={refresh}
          >
            刷新
          </Button>
          {children}
        </>
      }
    />
  );
}

export function Pager({
  page,
  total,
  change,
}: {
  page: number;
  total: number;
  change: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="table-footer">
      <span>共 {total} 条记录</span>
      {pages > 1 && (
        <div className="actions">
          <Button
            size="sm"
            variant="secondary"
            disabled={page === 1}
            onClick={() => change(page - 1)}
          >
            上一页
          </Button>
          <span>
            {page} / {pages}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={page >= pages}
            onClick={() => change(page + 1)}
          >
            下一页
          </Button>
        </div>
      )}
    </div>
  );
}

export function useDiscard(dirty: boolean) {
  const [modal, holder] = Modal.useModal();
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const title = '放弃未保存的修改？';
  const content = '离开后，当前修改将丢失。';
  return {
    confirmChange: modal.confirm,
    discard: (next: () => void) => {
      if (!dirty) next();
      else
        modal.confirm({ title, content, okText: '放弃修改', cancelText: '继续编辑', onOk: next });
    },
    dialogs: (
      <>
        {holder}
        <Modal
          title={title}
          open={blocker.state === 'blocked'}
          okText="放弃修改"
          cancelText="继续编辑"
          onOk={blocker.proceed}
          onCancel={blocker.reset}
        >
          {content}
        </Modal>
      </>
    ),
  };
}

export function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}
export function sameSet<T>(before: T[], after: T[]) {
  return before.length === after.length && before.every((v) => after.includes(v));
}
