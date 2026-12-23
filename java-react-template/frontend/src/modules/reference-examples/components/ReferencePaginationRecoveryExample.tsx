import { Alert, Button, Drawer, Empty, Input, Select, Space, Table, Typography, type TablePaginationConfig } from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';

type ItemStatus = 'enabled' | 'disabled';

interface DemoItem {
  id: number;
  name: string;
  owner: string;
  status: ItemStatus;
  updatedAt: string;
}

function formatTime(date: Date): string {
  return dayjs(date).format('YYYY-MM-DD HH:mm:ss');
}

function createSeedItems(): DemoItem[] {
  return Array.from({ length: 23 }).map((_, index) => ({
    id: index + 1,
    name: `应用 ${String(index + 1).padStart(2, '0')}`,
    owner: ['运营部', 'AI 团队', '产品部', '质控组', '财务部'][(index + 5) % 5],
    status: index % 3 === 0 ? 'disabled' : 'enabled',
    updatedAt: formatTime(new Date(Date.now() - index * 40 * 60 * 1000)),
  }));
}

export function ReferencePaginationRecoveryExample() {
  const [allItems, setAllItems] = useState<DemoItem[]>(createSeedItems);
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState<'all' | ItemStatus>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(7);
  const [drawerItem, setDrawerItem] = useState<DemoItem>();
  const [message, setMessage] = useState<string>();

  const filteredItems = useMemo(() => {
    const keywordNormalized = keyword.trim().toLocaleLowerCase();
    return allItems.filter((item) => {
      const keywordMatch =
        !keywordNormalized ||
        [item.name, item.owner].some((value) => value.toLocaleLowerCase().includes(keywordNormalized));
      const statusMatch = status === 'all' || item.status === status;
      return keywordMatch && statusMatch;
    });
  }, [allItems, keyword, status]);

  const start = (page - 1) * pageSize;
  const pagedItems = filteredItems.slice(start, start + pageSize);
  const shouldKeepPage = pagedItems.length > 0 || page === 1;

  const pagination: TablePaginationConfig = {
    current: page,
    pageSize,
    total: filteredItems.length,
    showSizeChanger: true,
    showTotal: (total) => `共 ${total} 条`,
    onChange: (nextPage, nextPageSize) => {
      setPage(nextPage);
      setPageSize(nextPageSize);
    },
  };

  function search() {
    setPage(1);
  }

  function reset() {
    setKeyword('');
    setStatus('all');
    setPage(1);
    setPageSize(7);
  }

  function removeItem(id: number) {
    setAllItems((current) => {
      const next = current.filter((item) => item.id !== id);
      const afterTotal = next.filter((item) => {
        const keywordNormalized = keyword.trim().toLocaleLowerCase();
        const keywordMatch =
          !keywordNormalized ||
          [item.name, item.owner].some((value) => value.toLocaleLowerCase().includes(keywordNormalized));
        const statusMatch = status === 'all' || item.status === status;
        return keywordMatch && statusMatch;
      }).length;
      if (afterTotal <= (page - 1) * pageSize && page > 1) {
        setPage((previous) => Math.max(1, previous - 1));
      }
      return next;
    });
    setMessage('已删除 1 条记录，当前列表状态已自动回退到可显示页。');
  }

  function openDetail(item: DemoItem) {
    setMessage(undefined);
    setDrawerItem(item);
  }

  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="info"
        title="列表状态恢复样例"
        description="演示：分页删除后自动回退页码；进入详情后返回，筛选和分页状态不丢失。"
      />
      <Space direction="vertical" className="reference-examples__full-width">
        <Space wrap>
          <Input
            value={keyword}
            allowClear
            placeholder="搜索名称或负责人"
            onChange={(event) => setKeyword(event.target.value)}
            onPressEnter={search}
            className="reference-examples__filter-input"
          />
          <Select
            value={status}
            options={[
              { value: 'all', label: '全部' },
              { value: 'enabled', label: '启用' },
              { value: 'disabled', label: '禁用' },
            ]}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
            className="reference-examples__filter-select"
          />
          <Button onClick={search}>查询</Button>
          <Button onClick={reset}>重置</Button>
        </Space>
        {message ? <Alert showIcon type="success" title={message} closable /> : null}
        <Table<DemoItem>
          rowKey="id"
          columns={[
            {
              title: '名称',
              dataIndex: 'name',
              render: (value: string, item) => (
                <Button type="link" onClick={() => openDetail(item)} className="reference-examples__link-button">
                  {value}
                </Button>
              ),
            },
            { title: '负责人', dataIndex: 'owner', width: 120 },
            {
              title: '状态',
              dataIndex: 'status',
              width: 100,
              render: (value: ItemStatus) => <Typography.Text>{value === 'enabled' ? '启用' : '禁用'}</Typography.Text>,
            },
            {
              title: '更新时间',
              dataIndex: 'updatedAt',
              width: 200,
              responsive: ['md'],
            },
            {
              title: '操作',
              width: 140,
              render: (_, item) => (
                <Button type="link" danger onClick={() => removeItem(item.id)}>
                  删除
                </Button>
              ),
            },
          ]}
          dataSource={pagedItems}
          locale={{ emptyText: <Empty description="当前页无数据" /> }}
          pagination={shouldKeepPage ? pagination : { ...pagination, current: Math.max(1, page - 1) }}
        />
      </Space>
      <Drawer
        title="应用详情"
        width={480}
        open={Boolean(drawerItem)}
        onClose={() => setDrawerItem(undefined)}
      >
        {drawerItem ? (
          <Space direction="vertical" className="reference-examples__full-width">
            <Typography.Text strong>返回列表后，筛选与分页会恢复。</Typography.Text>
            <Typography.Paragraph>
              名称：{drawerItem.name}
            </Typography.Paragraph>
            <Typography.Paragraph>
              负责人：{drawerItem.owner}
            </Typography.Paragraph>
            <Typography.Paragraph>
              状态：{drawerItem.status === 'enabled' ? '启用' : '禁用'}
            </Typography.Paragraph>
            <Typography.Paragraph>
              更新时间：{drawerItem.updatedAt}
            </Typography.Paragraph>
          </Space>
        ) : null}
      </Drawer>
    </div>
  );
}
