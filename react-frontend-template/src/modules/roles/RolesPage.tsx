import { useRef, useState, type FormEvent } from 'react';
import { Modal } from 'antd';
import { Plus } from 'lucide-react';
import type { Permission, Role } from '../../generated/api';
import { getApiErrorMessage } from '../../shared/api/api-error';
import { pageSize } from '../../shared/api/application-response';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { usePermission } from '../../shared/hooks/use-permission';
import { ErrorState } from '../../shared/components/error-state/ErrorState';
import {
  PageHeading,
  Pager,
  sameSet,
  toggle,
  useDiscard,
} from '../../shared/components/management/Management';
import { Badge, Button, Card, Input, restoreFocusToTrigger, StateView } from '../../shared/ui';
import { protectedRole, roleIssue, validSelection } from './model/role';
import { useRoles } from './hooks/use-roles';
import { createRole, setPermissions } from './api/roles';

function Choices({
  options,
  values,
  change,
  disabled,
}: {
  options: Permission[];
  values: string[];
  change: (next: string[]) => void;
  disabled: boolean;
}) {
  return (
    <fieldset className="options" disabled={disabled}>
      <legend>业务权限</legend>
      {options.length === 0 ? (
        <p>暂无可配置的业务权限。</p>
      ) : (
        options.map((item) => (
          <label key={item.code} className="choice">
            <input
              type="checkbox"
              checked={values.includes(item.code)}
              onChange={() => change(toggle(values, item.code))}
            />
            {item.label}
            <code>{item.code}</code>
          </label>
        ))
      )}
    </fieldset>
  );
}

export default function RolesPage() {
  const { apiClient, queryClient } = useAppRuntime();
  const { can } = usePermission();
  const [page, setPage] = useState(1);
  const { roles, catalog } = useRoles(page);
  const [id, setId] = useState<number>();
  const rows = roles.data?.rows ?? [];
  const current = rows.find((row) => row.id === id) ?? rows[0];
  const [creating, setCreating] = useState(false);
  const createTriggerRef = useRef<HTMLElement | null>(null);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [draft, setDraft] = useState<string[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const values = draft ?? current?.permissions ?? [];
  const dirty = creating
    ? Boolean(key || name || values.length)
    : Boolean(current && !sameSet(values, current.permissions));
  const { dialogs, discard, confirmChange } = useDiscard(dirty);
  const total = roles.data?.total ?? 0;
  const options = catalog.data ?? [];
  const incomplete =
    current && !protectedRole(current) && !validSelection(current.permissions, options);
  const readOnly = !current || protectedRole(current) || incomplete || !can('system:role:edit');
  function reset() {
    setCreating(false);
    setKey('');
    setName('');
    setDraft(undefined);
    setError('');
    setNotice('');
  }
  function leave(next: () => void) {
    if (!busy)
      discard(() => {
        reset();
        next();
      });
  }
  function closeCreateModal() {
    leave(() => {
      restoreFocusToTrigger(createTriggerRef.current);
    });
  }
  function refresh() {
    leave(() => {
      void roles.refetch();
      void catalog.refetch();
    });
  }
  async function save() {
    setBusy(true);
    setError('');
    try {
      const saved: Role = creating
        ? await createRole(apiClient, { name: name.trim(), key: key.trim(), permissions: values })
        : await setPermissions(apiClient, current.id, { permissions: values });
      reset();
      setId(saved.id);
      if (creating) setPage(Math.ceil((total + 1) / pageSize));
      setNotice(
        creating ? '已创建角色「' + saved.name + '」' : '已保存「' + saved.name + '」的权限',
      );
      void queryClient.invalidateQueries({ queryKey: ['roles'] });
    } catch (cause) {
      setError(
        getApiErrorMessage(cause, {
          'COMMON.CONFLICT': '该角色标识已存在，请更换标识。',
          'COMMON.INVALID_ARGUMENT': '请检查角色标识和所选业务权限。',
        }),
      );
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (
      busy ||
      catalog.isFetching ||
      roles.isFetching ||
      (creating ? !can('system:role:add') : readOnly)
    )
      return;
    if (creating) {
      const issue = roleIssue(name.trim(), key.trim());
      if (issue) return setError(issue);
    }
    if (!validSelection(values, options)) return setError('存在不可配置的权限，请刷新后重试。');
    if (!creating && !values.length)
      confirmChange({
        title: '清空业务权限？',
        content: '仅持有此角色的成员将失去业务访问权限。',
        okText: '确认清空',
        cancelText: '取消',
        onOk: save,
      });
    else void save();
  }
  return (
    <section>
      <PageHeading
        title="角色与权限"
        description="查看内置角色范围，创建普通业务角色并配置可开放的业务访问权限。"
        refresh={refresh}
        loading={busy || roles.isFetching || catalog.isFetching}
      />
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {roles.isError || catalog.isError ? (
        <Card padding="none">
          <ErrorState
            title="角色与权限加载失败"
            message={getApiErrorMessage(roles.error ?? catalog.error)}
            onRetry={refresh}
          />
        </Card>
      ) : roles.isPending || catalog.isPending ? (
        <Card padding="none">
          <StateView kind="loading" headingAs="p" title="正在加载角色…" />
        </Card>
      ) : (
        <div className="roles-grid">
          <Card
            padding="none"
            title={`角色列表（${total}）`}
            extra={
              can('system:role:add') ? (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busy}
                  icon={<Plus size={14} />}
                  onClick={(event) => {
                    createTriggerRef.current = event.currentTarget;
                    leave(() => {
                      setCreating(true);
                      setDraft([]);
                    });
                  }}
                >
                  新建角色
                </Button>
              ) : undefined
            }
          >
            <div className="role-list">
              {rows.map((role) => (
                <button
                  type="button"
                  className="role-item"
                  key={role.id}
                  aria-pressed={role.id === current.id}
                  disabled={busy}
                  onClick={() => {
                    if (role.id !== current.id) leave(() => setId(role.id));
                  }}
                >
                  <span>
                    <strong>{role.name}</strong>
                    <code>{role.key}</code>
                  </span>
                  {protectedRole(role) && <Badge>内置只读</Badge>}
                </button>
              ))}
            </div>
            <Pager
              page={page}
              total={total}
              change={(next) =>
                leave(() => {
                  setPage(next);
                  setId(undefined);
                })
              }
            />
          </Card>
          {current ? (
            <form onSubmit={submit}>
              <Card
                title={current.name}
                subtitle={<code>{current.key}</code>}
                extra={
                  <Badge tone="brand">
                    {protectedRole(current) ? '内置只读' : readOnly ? '只读' : '普通角色'}
                  </Badge>
                }
                footer={
                  !readOnly ? (
                    <>
                      <span className="warning">{dirty && !creating ? '有未保存的修改' : ''}</span>
                      <div className="actions">
                        <Button
                          variant="secondary"
                          disabled={!dirty || busy || creating}
                          onClick={() => leave(() => undefined)}
                        >
                          取消修改
                        </Button>
                        <Button
                          type="submit"
                          variant="primary"
                          loading={busy}
                          disabled={!dirty || creating}
                        >
                          保存权限
                        </Button>
                      </div>
                    </>
                  ) : undefined
                }
              >
                <div className="role-body">
                  {protectedRole(current) ? (
                    <>
                      <p>
                        {current.key === 'admin'
                          ? '内置超级管理员角色不可修改或手动分配，默认持有全量应用权限。'
                          : '内置角色为只读定义，仅预置超级管理员可将其分配给其他成员。'}
                      </p>
                      <h3>固定权限</h3>
                      <div className="cell-tags">
                        {current.permissions.map((code) => (
                          <Badge key={code}>
                            <code>{code}</code>
                          </Badge>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <Choices
                        options={options}
                        values={creating ? current.permissions : values}
                        change={(next) => {
                          setDraft(next);
                          setNotice('');
                        }}
                        disabled={readOnly || busy}
                      />
                      <p>普通角色仅支持配置业务权限，不能授予系统管理权限。</p>
                      {incomplete && (
                        <p className="warning" role="alert">
                          现有授权与权限目录不一致，已暂停编辑，请刷新后重试。
                        </p>
                      )}
                      {!creating && !values.length && (
                        <p className="warning">
                          当前未勾选任何业务权限。仅持有该角色的成员将无法访问业务。
                        </p>
                      )}
                      {!creating && error && (
                        <p className="form-error" role="alert">
                          {error}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </Card>
            </form>
          ) : (
            <Card padding="none">
              <StateView kind="empty" compact title="暂无角色" />
            </Card>
          )}
        </div>
      )}
      {creating && (
        <Modal
          open
          title="新建角色"
          footer={null}
          closable={!busy}
          afterClose={() => restoreFocusToTrigger(createTriggerRef.current)}
          onCancel={closeCreateModal}
        >
          <form className="admin-form" noValidate onSubmit={submit}>
            <p>创建普通业务角色，可直接勾选可开放的业务权限。</p>
            <label className="field">
              角色名称
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              角色标识
              <Input
                placeholder="line-viewer"
                required
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            </label>
            <Choices options={options} values={values} change={setDraft} disabled={busy} />
            {error && (
              <div role="alert" className="form-error">
                {error}
              </div>
            )}
            <div className="actions">
              <Button variant="secondary" disabled={busy} onClick={closeCreateModal}>
                取消
              </Button>
              <Button type="submit" variant="primary" loading={busy}>
                创建角色
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {dialogs}
    </section>
  );
}
