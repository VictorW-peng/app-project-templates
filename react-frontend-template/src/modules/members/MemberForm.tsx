import { Modal } from 'antd';
import { useState, type FormEvent } from 'react';
import type { Member } from '../../generated/api';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { passwordIssue } from '../../shared/auth/password';
import { getApiErrorMessage } from '../../shared/api/api-error';
import { ErrorState } from '../../shared/components/error-state/ErrorState';
import { PasswordField } from '../../shared/components/password-field/PasswordField';
import { sameSet, toggle, useDiscard } from '../../shared/components/management/Management';
import { useOptions } from './hooks/use-members';
import { assignable } from './model/member';
import { createMember, setRoles } from './api/members';

export function MemberForm({
  member,
  cancel,
  saved,
}: {
  member?: Member;
  cancel: () => void;
  saved: (member: Member) => void;
}) {
  const { apiClient, config } = useAppRuntime();
  const admin = useCan('*:*:*');
  const options = useOptions();
  const available = options.data?.filter((role) => assignable(role, admin)) ?? [];
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const initial = member?.roles.map((role) => role.id) ?? [];
  const [ids, setIds] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dirty = Boolean(name || username || password) || !sameSet(initial, ids);
  const { dialogs, discard, confirmChange } = useDiscard(dirty);
  async function save() {
    setBusy(true);
    setError('');
    try {
      const data = member
        ? await setRoles(apiClient, member.id, { role_ids: ids })
        : await createMember(apiClient, {
            username: username.trim(),
            display_name: name.trim(),
            password,
            role_ids: ids,
          });
      saved(data);
    } catch (cause) {
      setError(
        getApiErrorMessage(cause, {
          'COMMON.CONFLICT': '该登录账号已存在，请更换账号。',
          'COMMON.INVALID_ARGUMENT': '请检查账号、密码和所选角色是否有效。',
        }),
      );
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!member) {
      if ([username, name].some((v) => !v.trim() || v.trim().length > 30))
        return setError('登录账号和显示名须为 1 至 30 个字符。');
      if (config.auth.loginMode === 'xinjing' && /^xj-/i.test(username.trim()))
        return setError('xj- 是芯境成员的保留前缀，请更换账号。');
      const issue = passwordIssue(password);
      if (issue) return setError(issue);
      if (!ids.length) return setError('请至少选择一个角色。');
    }
    if (ids.length > 100 || ids.some((id) => !available.some((role) => role.id === id)))
      return setError('请选择最多 100 个有效角色。');
    if (!ids.length)
      confirmChange({
        title: '撤掉全部角色？',
        content: '成员仍可登录，但将失去业务和管理权限。',
        okText: '确认撤掉',
        cancelText: '取消',
        onOk: save,
      });
    else void save();
  }
  const close = () => {
    if (!busy) discard(cancel);
  };
  return (
    <>
      <Modal
        open
        title={member ? '分配角色' : '新建成员'}
        footer={null}
        onCancel={close}
        closable={!busy}
      >
        <form className="admin-form" onSubmit={submit} noValidate>
          {member ? (
            <p>
              {member.display_name}（{member.username}） · 保存后整组替换角色。
            </p>
          ) : (
            <>
              <p>开通本地登录账号并分配初始角色（至少选择一个角色）。</p>
              <label className="field">
                登录账号
                <input
                  className="input"
                  autoComplete="off"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </label>
              <label className="field">
                显示名
                <input
                  className="input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <PasswordField
                creating
                id="initial-password"
                label="初始密码"
                value={password}
                onChange={setPassword}
              />
            </>
          )}
          <fieldset className="options" disabled={busy}>
            <legend>{member ? '勾选角色' : '分配角色'}</legend>
            {options.isPending ? (
              <p aria-busy="true">正在加载角色…</p>
            ) : options.isError ? (
              <ErrorState
                title="角色加载失败"
                message={getApiErrorMessage(options.error)}
                onRetry={() => void options.refetch()}
              />
            ) : available.length === 0 ? (
              <p>暂无可分配角色。</p>
            ) : (
              available.map((role) => (
                <label className="choice" key={role.id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(role.id)}
                    onChange={() => setIds(toggle(ids, role.id))}
                  />
                  {role.name}
                  <code>{role.key}</code>
                </label>
              ))
            )}
          </fieldset>
          {member && !ids.length && <p className="warning">保存后将撤掉该成员全部角色。</p>}
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <div className="actions">
            <button type="button" className="btn btn--secondary" disabled={busy} onClick={close}>
              取消
            </button>
            <button
              className="btn btn--primary"
              disabled={busy || !options.isSuccess || Boolean(member && !dirty)}
            >
              {member ? '保存角色' : '创建成员'}
            </button>
          </div>
        </form>
      </Modal>
      {dialogs}
    </>
  );
}
