import { MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons';
import { Button, Layout, Space, Typography } from 'antd';
import { useState, type ReactNode } from 'react';

const { Content, Footer, Header, Sider } = Layout;

export function ShellLayout({
  title,
  headerTitle,
  headerKicker,
  navigation,
  headerActions,
  children,
}: {
  title?: string;
  headerTitle?: string;
  headerKicker?: string;
  navigation?: ReactNode;
  headerActions?: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <Layout className={`shell-layout${navigation ? ' shell-layout--standalone' : ' shell-layout--embed'}`}>
      {navigation ? (
        <Sider
          className="shell-layout__sider"
          breakpoint="lg"
          collapsed={collapsed}
          collapsedWidth={0}
          onCollapse={setCollapsed}
          trigger={null}
          theme="light"
          width={232}
        >
          <div className="shell-layout__brand">
            <span className="shell-layout__brand-mark" aria-hidden="true">
              {title?.slice(0, 1).toUpperCase() ?? 'A'}
            </span>
            <span className="shell-layout__brand-copy">
              <strong>{title}</strong>
              <small>管理工作台</small>
            </span>
          </div>
          {navigation}
        </Sider>
      ) : null}
      <Layout className="shell-layout__main">
        {title ? (
          <Header className="shell-layout__header" role="banner">
            <Space className="shell-layout__header-leading" size="middle">
              {navigation ? (
                <Button
                  type="text"
                  className="shell-layout__collapse-button"
                  aria-label={collapsed ? '展开导航' : '收起导航'}
                  title={collapsed ? '展开导航' : '收起导航'}
                  icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                  onClick={() => setCollapsed((value) => !value)}
                />
              ) : null}
              <div>
                <Typography.Title level={1}>{headerTitle ?? title}</Typography.Title>
                {navigation ? (
                  <span className="shell-layout__header-kicker">{headerKicker ?? '系统管理'}</span>
                ) : null}
              </div>
            </Space>
            {headerActions ? <div className="shell-layout__header-actions">{headerActions}</div> : null}
          </Header>
        ) : null}
        <Content className="shell-layout__content">
          <section>{children}</section>
        </Content>
        {navigation ? <Footer className="shell-layout__footer">React Frontend Template</Footer> : null}
      </Layout>
    </Layout>
  );
}
