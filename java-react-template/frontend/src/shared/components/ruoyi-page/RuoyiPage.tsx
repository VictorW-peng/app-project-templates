import { ReloadOutlined, SearchOutlined, SettingOutlined } from '@ant-design/icons';
import { Button, Checkbox, Modal, Space, Tooltip } from 'antd';
import { useMemo, useState, type ReactNode } from 'react';
import { ErrorState } from '../error-state/ErrorState';

import './ruoyi-page.css';

export type RuoyiColumnConfig = {
  key: string;
  label: string;
  visible: boolean;
};

export function useRuoyiColumns(initialColumns: RuoyiColumnConfig[]) {
  const [columns, setColumns] = useState<RuoyiColumnConfig[]>(initialColumns);
  const visibleKeys = useMemo(
    () => new Set(columns.filter((column) => column.visible).map((column) => column.key)),
    [columns],
  );

  return {
    columns,
    visibleKeys,
    setVisibleKeys(keys: string[]) {
      const nextKeys = new Set(keys);
      setColumns((current) =>
        current.map((column) => ({ ...column, visible: nextKeys.has(column.key) })),
      );
    },
  };
}

export function RuoyiPage({
  title,
  selectedCount = 0,
  error,
  onRetry,
  showSearch,
  search,
  actions,
  rightToolbar,
  children,
}: {
  title?: string;
  description?: string;
  selectedCount?: number;
  error?: string;
  onRetry?: () => void;
  showSearch: boolean;
  search: ReactNode;
  actions?: ReactNode;
  rightToolbar: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="ruoyi-page app-container">
      {showSearch ? <section className="ruoyi-page__query" aria-label="筛选条件">{search}</section> : null}
      <section className="ruoyi-page__results" aria-label={title ? `${title}列表` : '数据列表'}>
      <div className="ruoyi-page__operator-row">
        <Space className="ruoyi-page__operator-buttons" size={8} wrap>
          {actions}
        </Space>
        {rightToolbar}
      </div>
      {selectedCount > 0 ? <p className="ruoyi-page__selection" role="status">已选择 <strong>{selectedCount}</strong> 项，可使用上方批量操作。</p> : null}
      <div className="ruoyi-page__table">
        {error ? <ErrorState title="加载失败" message={error} onRetry={onRetry} /> : children}
      </div>
      </section>
    </div>
  );
}

export function RuoyiRightToolbar({
  showSearch,
  onToggleSearch,
  onRefresh,
  columns,
  visibleKeys,
  onVisibleKeysChange,
}: {
  showSearch: boolean;
  onToggleSearch: () => void;
  onRefresh: () => void;
  columns?: RuoyiColumnConfig[];
  visibleKeys?: Set<string>;
  onVisibleKeysChange?: (keys: string[]) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Space className="ruoyi-page__right-toolbar" size={8}>
        <Tooltip title={showSearch ? '隐藏搜索' : '显示搜索'}>
          <Button
            aria-label={showSearch ? '隐藏搜索' : '显示搜索'}
            className="ruoyi-page__toolbar-button"
            size="small"
            onClick={onToggleSearch}
            icon={<SearchOutlined />}
          />
        </Tooltip>
        <Tooltip title="刷新">
          <Button
            aria-label="刷新列表"
            className="ruoyi-page__toolbar-button"
            size="small"
            onClick={onRefresh}
            icon={<ReloadOutlined />}
          />
        </Tooltip>
        {columns && visibleKeys && onVisibleKeysChange ? (
          <Tooltip title="显隐列">
            <Button
              aria-label="显隐列"
              className="ruoyi-page__toolbar-button"
              size="small"
              onClick={() => setOpen(true)}
              icon={<SettingOutlined />}
            />
          </Tooltip>
        ) : null}
      </Space>
      {columns && visibleKeys && onVisibleKeysChange ? (
        <Modal
          className="ruoyi-dialog"
          title="显示/隐藏"
          open={open}
          okText="确定"
          cancelText="取消"
          onCancel={() => setOpen(false)}
          onOk={() => setOpen(false)}
        >
          <Checkbox.Group
            className="ruoyi-page__column-checks"
            options={columns.map((column) => ({ label: column.label, value: column.key }))}
            value={[...visibleKeys]}
            onChange={(keys) => onVisibleKeysChange(keys.map(String))}
          />
        </Modal>
      ) : null}
    </>
  );
}
