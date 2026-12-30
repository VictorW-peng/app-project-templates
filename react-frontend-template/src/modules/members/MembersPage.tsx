import { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { Modal } from 'antd';
import type { Member } from '../../generated/api';
import { getApiErrorMessage } from '../../shared/api/api-error';
import { pageSize } from '../../shared/api/application-response';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { usePermission } from '../../shared/hooks/use-permission';
import { useSession } from '../../shared/hooks/use-session';
import { ErrorState } from '../../shared/components/error-state/ErrorState';
import { PageHeading, Pager } from '../../shared/components/management/Management';
import { Badge, Button, Card, restoreFocusToTrigger, Segmented, StateView } from '../../shared/ui';
import { protectedMember } from './model/member';
import { IdentityForm } from './IdentityForm';
import { sources, type IdentityAction } from './model/xinjing';
import { useMembers, usePending } from './hooks/use-members';
import { setStatus } from './api/members';
import { MemberForm } from './MemberForm';

export default function MembersPage() {
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Member | 'new'>();
  const [target, setTarget] = useState<Member>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const session = useSession();
  const { apiClient, queryClient, config } = useAppRuntime();
  const xinjing = config.auth.loginMode === 'xinjing';
  const [identity, setIdentity] = useState<IdentityAction>();
  const [showPending, setShowPending] = useState(false);
  const [pendingPage, setPendingPage] = useState(1);
  const pending = usePending(pendingPage);
  const { can } = usePermission();
  const members = useMembers(page);
  const total = members.data?.total ?? 0;
  function closeWithFocus(resetState: () => void) {
    resetState();
    restoreFocusToTrigger(lastTriggerRef.current);
  }
  function finishIdentity(message: string) {
    closeWithFocus(() => setIdentity(undefined));
    setNotice(message);
    setPendingPage(1);
    // 首次加载尚无缓存时，invalidate 会复用变更前的请求。重置两类列表，取消旧请求并重取当前页。
    void queryClient.resetQueries({ queryKey: ['members'] });
  }
  function saved(member: Member) {
    const adding = form === 'new';
    closeWithFocus(() => {
      setForm(undefined);
      setTarget(undefined);
    });
    setNotice(
      adding
        ? '已创建成员「' + member.display_name + '」'
        : '已更新成员「' + member.display_name + '」',
    );
    if (adding) setPage(Math.ceil((total + 1) / pageSize));
    void queryClient.invalidateQueries({ queryKey: ['members'] });
  }
  async function changeStatus() {
    if (!target || busy) return;
    setBusy(true);
    setError('');
    try {
      saved(await setStatus(apiClient, target.id, { enabled: !target.enabled }));
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  const action = target?.enabled ? '停用' : '启用';
  return (
    <section>
      <PageHeading
        title="成员管理"
        description="开通本地登录账号、分配角色，或停用成员以立即撤销其全部活跃会话。"
        loading={members.isFetching || pending.isFetching}
        refresh={() => {
          setNotice('');
          void members.refetch();
          if (xinjing) void pending.refetch();
        }}
      >
        {xinjing && (can('system:user:add') || can('system:user:edit')) && (
          <Button
            variant="secondary"
            onClick={(event) => {
              lastTriggerRef.current = event.currentTarget;
              setIdentity({ kind: 'prelink' });
            }}
          >
            预先关联芯境身份
          </Button>
        )}
        {can('system:user:add') && (
          <Button
            variant="primary"
            icon={<Plus size={15} />}
            onClick={(event) => {
              lastTriggerRef.current = event.currentTarget;
              setForm('new');
            }}
          >
            新建成员
          </Button>
        )}
      </PageHeading>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <Card
        padding="none"
        extra={
          xinjing ? (
            <Segmented
              size="sm"
              value={showPending ? 'pending' : 'members'}
              onChange={(next) => setShowPending(next === 'pending')}
              options={[
                {
                  value: 'members',
                  label: `正式成员${members.data ? `（${total}）` : ''}`,
                },
                {
                  value: 'pending',
                  label: `待授权首访${pending.data ? `（${pending.data.total}）` : ''}`,
                },
              ]}
            />
          ) : undefined
        }
      >
        {showPending ? (
          pending.isError ? (
            <ErrorState
              title="待授权首访加载失败"
              message={getApiErrorMessage(pending.error)}
              onRetry={() => void pending.refetch()}
            />
          ) : pending.isPending ? (
            <StateView kind="loading" headingAs="p" title="正在加载待授权首访…" />
          ) : (
            <>
              {!pending.data.rows.length ? (
                <StateView kind="empty" compact title="暂无待授权首访记录" />
              ) : (
                <div className="table-scroll">
                  <table className="data-table" aria-label="待授权首访">
                    <thead>
                      <tr>
                        <th>受信主体摘要</th>
                        <th>首次访问时间</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pending.data.rows.map((row) => (
                        <tr key={row.id}>
                          <td>
                            <code>{row.subject_hint}</code>
                          </td>
                          <td>
                            <time dateTime={row.first_seen_at}>
                              {new Date(row.first_seen_at).toLocaleString('zh-CN')}
                            </time>
                          </td>
                          <td>
                            <div className="actions">
                              {can('system:user:add') && (
                                <button
                                  type="button"
                                  className="text-action"
                                  onClick={(event) => {
                                    lastTriggerRef.current = event.currentTarget;
                                    setIdentity({ kind: 'create', pending: row });
                                  }}
                                >
                                  开通为新成员
                                </button>
                              )}
                              {can('system:user:edit') && (
                                <button
                                  type="button"
                                  className="text-action"
                                  onClick={(event) => {
                                    lastTriggerRef.current = event.currentTarget;
                                    setIdentity({ kind: 'link', pending: row });
                                  }}
                                >
                                  关联已有成员
                                </button>
                              )}
                              {!can('system:user:add') && !can('system:user:edit') && '只读'}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Pager page={pendingPage} total={pending.data.total} change={setPendingPage} />
            </>
          )
        ) : members.isError ? (
          <ErrorState
            title="成员加载失败"
            message={getApiErrorMessage(members.error)}
            onRetry={() => void members.refetch()}
          />
        ) : members.isPending ? (
          <StateView kind="loading" headingAs="p" title="正在加载成员…" />
        ) : (
          <>
            {!members.data.rows.length ? (
              <StateView kind="empty" compact title="暂无成员" />
            ) : (
              <div className="table-scroll">
                <table className="data-table members-table" aria-label="成员列表">
                  <thead>
                    <tr>
                      {[
                        '编号',
                        '显示名',
                        '登录账号',
                        ...(xinjing ? ['登录来源'] : []),
                        '已分配角色',
                        '状态',
                        '操作',
                      ].map((title) => (
                        <th key={title}>{title}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {members.data.rows.map((row) => {
                      const source = members.data.sources?.get(row.id);
                      const protectedRow =
                        session?.status !== 'authenticated' ||
                        protectedMember(row, session.user.id, can('*:*:*'));
                      return (
                        <tr key={row.id}>
                          <td className="cell-id">{row.id}</td>
                          <td className="cell-title">
                            {row.display_name}
                            {session?.status === 'authenticated' && session.user.id === row.id && (
                              <Badge tone="brand">本人</Badge>
                            )}
                          </td>
                          <td>
                            <code>{row.username}</code>
                          </td>
                          {source && (
                            <td>
                              <Badge>{sources[source.source]}</Badge>{' '}
                              {source.subject_hint && <code>{source.subject_hint}</code>}
                            </td>
                          )}
                          <td>
                            <div className="cell-tags">
                              {row.roles.length ? (
                                row.roles.map((role) => <Badge key={role.id}>{role.name}</Badge>)
                              ) : (
                                <Badge tone="warning">未分配角色</Badge>
                              )}
                            </div>
                          </td>
                          <td>
                            <Badge dot tone={row.enabled ? 'success' : 'neutral'}>
                              {row.enabled ? '已启用' : '已停用'}
                            </Badge>
                          </td>
                          <td>
                            {protectedRow ? (
                              '受保护'
                            ) : !can('system:user:edit') && !can('system:user:status') ? (
                              '只读'
                            ) : (
                              <div className="actions">
                                {can('system:user:edit') && (
                                  <button
                                    type="button"
                                    className="text-action"
                                    onClick={(event) => {
                                      lastTriggerRef.current = event.currentTarget;
                                      setForm(row);
                                    }}
                                  >
                                    分配角色
                                  </button>
                                )}
                                {can('system:user:status') && (
                                  <button
                                    type="button"
                                    className={
                                      row.enabled
                                        ? 'text-action text-action--danger'
                                        : 'text-action'
                                    }
                                    onClick={(event) => {
                                      lastTriggerRef.current = event.currentTarget;
                                      setError('');
                                      setTarget(row);
                                    }}
                                  >
                                    {row.enabled ? '停用' : '启用'}
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <Pager page={page} total={total} change={setPage} />
          </>
        )}
      </Card>
      {identity && (
        <IdentityForm
          action={identity}
          cancel={() => closeWithFocus(() => setIdentity(undefined))}
          finish={finishIdentity}
        />
      )}
      {form && (
        <MemberForm
          member={form === 'new' ? undefined : form}
          cancel={() => closeWithFocus(() => setForm(undefined))}
          saved={saved}
        />
      )}
      {target && (
        <Modal
          open
          title={action + '成员「' + target.display_name + '」？'}
          okText={'确认' + action}
          cancelText="取消"
          okButtonProps={{ danger: target.enabled }}
          confirmLoading={busy}
          afterClose={() => restoreFocusToTrigger(lastTriggerRef.current)}
          onCancel={() => {
            if (!busy) closeWithFocus(() => setTarget(undefined));
          }}
          onOk={() => void changeStatus()}
        >
          <p>
            {target.enabled
              ? '停用后将立即撤销全部活跃会话，该成员无法登录。'
              : '启用后该成员可重新登录，旧会话不会恢复。'}
          </p>
          {error && (
            <div role="alert" className="form-error">
              {error}
            </div>
          )}
        </Modal>
      )}
    </section>
  );
}
