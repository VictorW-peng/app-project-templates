import { Modal } from 'antd';
import { useRef, useState } from 'react';
import { getApiErrorMessage, normalizeApiError } from '../../shared/api/api-error';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { useSession } from '../../shared/hooks/use-session';
import { Pager, toggle, useDiscard } from '../../shared/components/management/Management';
import { ErrorState } from '../../shared/components/error-state/ErrorState';
import { useMembers, useOptions } from './hooks/use-members';
import { linkIdentity } from './api/xinjing';
import { assignable, protectedMember } from './model/member';
import type { IdentityAction } from './model/xinjing';

export function IdentityForm({
  action,
  cancel,
  finish,
}: {
  action: IdentityAction;
  cancel: () => void;
  finish: (message: string) => void;
}) {
  const { apiClient } = useAppRuntime();
  const session = useSession();
  const canCreate = useCan('system:user:add');
  const canLink = useCan('system:user:edit');
  const prelink = action.kind === 'prelink';
  const [creating, setCreating] = useState(action.kind === 'create' || (prelink && !canLink));
  const [subject, setSubject] = useState('');
  const [name, setName] = useState('');
  const [ids, setIds] = useState<number[]>([]);
  const [memberId, setMemberId] = useState<number>();
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const dirty = Boolean(subject || name || ids.length || memberId !== undefined);
  const { dialogs, discard } = useDiscard(dirty);
  const options = useOptions(creating && canCreate);
  const available = options.data?.filter((role) => assignable(role, false)) ?? [];
  const members = useMembers(page, !creating && canLink);
  const candidates =
    members.data?.rows.filter(
      (row) =>
        session?.status === 'authenticated' &&
        row.enabled &&
        members.data.sources?.get(row.id)?.source === 'local' &&
        !protectedMember(row, session.user.id, false),
    ) ?? [];
  const ready = creating ? canCreate && options.isSuccess : canLink && members.isSuccess;
  async function submit() {
    if (submitting.current || !ready) return;
    if (!subject.trim()) return setError('请核实并输入完整主体标识。');
    if (prelink && subject !== subject.trim()) return setError('预关联主体不能含首尾空白。');
    if (prelink && new TextEncoder().encode(subject).length > 1024)
      return setError('预关联主体的 UTF-8 长度不能超过 1024 字节。');
    if (creating) {
      if (!name.trim() || name.trim().length > 30) return setError('显示名须为 1 至 30 个字符。');
      if (
        !ids.length ||
        ids.length > 100 ||
        ids.some((id) => !available.some((role) => role.id === id))
      )
        return setError('请选择 1 至 100 个普通角色。');
    } else if (!candidates.some((row) => row.id === memberId))
      return setError('请核实并选择要关联的成员。');
    const identity = prelink
      ? { sub: subject }
      : { pending_id: action.pending.id, expected_sub: subject };
    const target =
      !creating && memberId !== undefined
        ? { member_id: memberId }
        : { display_name: name.trim(), role_ids: ids };
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await linkIdentity(apiClient, { ...identity, ...target });
      finish(
        creating
          ? '已开通芯境成员，请从芯境重新进入应用。'
          : '已关联芯境身份，原成员角色与登录限制不变。',
      );
    } catch (cause) {
      if (normalizeApiError(cause).status === 409) {
        finish('主体不匹配或关联已变更，已刷新列表，请重新核实。');
        return;
      }
      setError(getApiErrorMessage(cause));
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <Modal
        open
        title={prelink ? '预先关联芯境身份' : creating ? '开通为新成员' : '关联已有成员'}
        mask={{ closable: false }}
        closable={!busy}
        confirmLoading={busy}
        onCancel={() => {
          if (!busy) discard(cancel);
        }}
        onOk={() => void submit()}
        cancelText="取消"
        cancelButtonProps={{ disabled: busy }}
        okButtonProps={{ disabled: !ready }}
        okText={prelink ? '确认预先关联' : creating ? '确认开通' : '确认关联'}
      >
        <div className="admin-form">
          {!prelink && (
            <p>
              受信主体摘要 <code>{action.pending.subject_hint}</code>
            </p>
          )}
          <p>请从受控来源核实完整主体，不能仅凭摘要或姓名判断身份。</p>
          <label className="field">
            完整主体标识
            <input
              className="input"
              aria-describedby={prelink ? 'prelink-subject-hint' : undefined}
              autoComplete="off"
              spellCheck={false}
              required
              disabled={busy}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
          {prelink && (
            <p id="prelink-subject-hint">主体不能含首尾空白，UTF-8 长度最多 1024 字节。</p>
          )}
          {prelink && canCreate && canLink && (
            <div className="segmented">
              {[false, true].map((create) => (
                <button
                  key={String(create)}
                  className="segmented__tab"
                  aria-current={creating === create || undefined}
                  disabled={busy}
                  onClick={() => {
                    setCreating(create);
                    setError('');
                    setMemberId(undefined);
                  }}
                >
                  {create ? '开通为新成员' : '关联已有成员'}
                </button>
              ))}
            </div>
          )}
          {creating ? (
            <>
              <label className="field">
                显示名
                <input
                  className="input"
                  required
                  disabled={busy}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <fieldset className="options" disabled={busy}>
                <legend>分配普通角色</legend>
                {options.isError ? (
                  <ErrorState
                    title="角色加载失败"
                    message={getApiErrorMessage(options.error)}
                    onRetry={() => void options.refetch()}
                  />
                ) : options.isPending ? (
                  <p aria-busy="true">正在加载角色…</p>
                ) : !available.length ? (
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
              <p>只允许通过芯境登录，系统将生成只读内部账号。</p>
            </>
          ) : (
            <>
              <p className="warning">
                同名成员不会自动合并。请核实账号，关联后沿用原成员角色与历史记录，不额外开放密码登录。
              </p>
              <fieldset className="options" disabled={busy}>
                <legend>选择已有成员</legend>
                {members.isError ? (
                  <ErrorState
                    title="成员加载失败"
                    message={getApiErrorMessage(members.error)}
                    onRetry={() => void members.refetch()}
                  />
                ) : members.isPending ? (
                  <p aria-busy="true">正在加载成员…</p>
                ) : !candidates.length ? (
                  <p>本页没有可关联的本地成员。</p>
                ) : (
                  candidates.map((row) => (
                    <label className="choice" key={row.id}>
                      <input
                        type="radio"
                        name="candidate"
                        checked={memberId === row.id}
                        onChange={() => setMemberId(row.id)}
                      />
                      {row.display_name} <code>@{row.username}</code> ·{' '}
                      {row.roles.map((role) => role.name).join('、') || '未分配角色'} · 已启用
                    </label>
                  ))
                )}
              </fieldset>
              {!busy && members.data && (
                <Pager
                  page={page}
                  total={members.data.total}
                  change={(next) => {
                    setPage(next);
                    setMemberId(undefined);
                  }}
                />
              )}
            </>
          )}
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </div>
      </Modal>
      {dialogs}
    </>
  );
}
