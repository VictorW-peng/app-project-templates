import { ReloadOutlined, LockOutlined, InboxOutlined } from '@ant-design/icons';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { ErrorState } from '../../shared/components/error-state/ErrorState';
import { useLedger } from './hooks/use-ledger';
import { getApiErrorMessage } from '../../shared/api/api-error';

export function HomePage() {
  const runtime = useAppRuntime();
  const allowed = useCan('business:example:query');
  const query = useLedger(allowed);
  if (!allowed)
    return (
      <section className="surface-card state-card">
        <LockOutlined />
        <h1>暂无业务访问权限</h1>
        <p>当前账号没有查看工装台账的权限，请联系应用管理员。</p>
        <button className="btn btn--secondary" onClick={() => void runtime.auth.session?.recheck()}>
          重新核验权限
        </button>
      </section>
    );
  const refresh = () => void query.refetch();
  return (
    <section className="home-page">
      <div className="page-header">
        <div>
          <h1>产线工装台账</h1>
          <p>查看现场工装编号、名称及使用状态说明。</p>
        </div>
        <button className="btn btn--secondary" disabled={query.isFetching} onClick={refresh}>
          <ReloadOutlined />
          刷新
        </button>
      </div>
      <div className="surface-card">
        {query.isError ? (
          <ErrorState
            title="台账加载失败"
            message={getApiErrorMessage(query.error)}
            onRetry={refresh}
          />
        ) : query.isPending ? (
          <p className="state-card" aria-busy="true">
            正在加载台账…
          </p>
        ) : query.data.length === 0 ? (
          <div className="state-card">
            <InboxOutlined />
            <h2>暂无工装台账记录</h2>
            <p>当前台账没有记录，请稍后刷新。</p>
          </div>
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
      </div>
    </section>
  );
}
