import { RefreshCw } from 'lucide-react';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { ErrorState } from '../../shared/components/error-state/ErrorState';
import { PageHeader } from '../../shared/blocks';
import { Button, Card, StateView } from '../../shared/ui';
import { useLedger } from './hooks/use-ledger';
import { getApiErrorMessage } from '../../shared/api/api-error';
import '../../shared/components/management/management.css';
import './home.css';

export function HomePage() {
  const runtime = useAppRuntime();
  const allowed = useCan('business:example:query');
  const query = useLedger(allowed);
  if (!allowed)
    return (
      <Card padding="none">
        <StateView
          kind="forbidden"
          headingAs="h1"
          title="暂无业务访问权限"
          description="当前账号没有查看工装台账的权限，请联系应用管理员。"
          action={
            <Button onClick={() => void runtime.auth.session?.recheck()}>重新核验权限</Button>
          }
        />
      </Card>
    );
  const refresh = () => void query.refetch();
  return (
    <section className="home-page">
      <PageHeader
        title="产线工装台账"
        description="查看现场工装编号、名称及使用状态说明。"
        actions={
          <Button
            variant="secondary"
            loading={query.isFetching}
            icon={<RefreshCw size={14} />}
            onClick={refresh}
          >
            刷新
          </Button>
        }
      />
      <Card padding="none">
        {query.isError ? (
          <ErrorState
            title="台账加载失败"
            message={getApiErrorMessage(query.error)}
            onRetry={refresh}
          />
        ) : query.isPending ? (
          <StateView kind="loading" headingAs="p" title="正在加载台账…" />
        ) : query.data.length === 0 ? (
          <StateView
            kind="empty"
            title="暂无工装台账记录"
            description="当前台账没有记录，请稍后刷新。"
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table" aria-label="工装台账">
                <thead>
                  <tr>
                    <th>编号</th>
                    <th>工装名称</th>
                    <th>说明</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.map((item) => (
                    <tr key={item.id}>
                      <td className="cell-id">{item.id}</td>
                      <td className="cell-title">{item.title}</td>
                      <td className="cell-desc">{item.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer">共 {query.data.length} 条记录</div>
          </>
        )}
      </Card>
    </section>
  );
}
