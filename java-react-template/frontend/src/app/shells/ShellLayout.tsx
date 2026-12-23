import { MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons';
import { Button, Layout, Space } from 'antd';
import { useState, type ReactNode } from 'react';

const { Content, Header, Sider } = Layout;

export function ShellLayout({
  title,
  brandTitle,
  brandSubtitle,
  headerTitle,
  navigation,
  headerActions,
  siderFooter,
  children,
}: {
  title?: string;
  brandTitle?: string;
  brandSubtitle?: string;
  headerTitle?: string;
  navigation?: ReactNode | ((collapsed: boolean) => ReactNode);
  headerActions?: ReactNode;
  siderFooter?: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);

  const navigationNode = typeof navigation === 'function' ? navigation(collapsed) : navigation;

  return (
    <Layout
      className={`shell-layout${navigation ? ' shell-layout--standalone' : ' shell-layout--embed'}${
        collapsed ? ' shell-layout--collapsed' : ''
      }`}
    >
      {navigation ? (
        <Sider
          className="shell-layout__sider"
          breakpoint="lg"
          collapsed={collapsed}
          collapsedWidth={64}
          onCollapse={setCollapsed}
          trigger={null}
          theme="light"
          width={232}
        >
          <div className="shell-layout__brand">
            <span className="shell-layout__brand-mark" aria-hidden="true">
              {(brandTitle ?? title)?.slice(0, 1).toUpperCase() ?? 'P'}
            </span>
            <span className="shell-layout__brand-copy">
              <strong>{brandTitle ?? title}</strong>
              <small>{brandSubtitle ?? '管理工作台'}</small>
            </span>
          </div>
          {navigationNode}
          {siderFooter ? <div className="shell-layout__sider-footer">{siderFooter}</div> : null}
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
                  onClick={() => setCollapsed((value) => !value)}
                >
                  {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                </Button>
              ) : null}
              <h1 className="shell-layout__title">{headerTitle ?? title}</h1>
            </Space>
            {headerActions ? <div className="shell-layout__header-actions">{headerActions}</div> : null}
          </Header>
        ) : null}
        <Content className="shell-layout__content">
          <section>{children}</section>
        </Content>
      </Layout>
    </Layout>
  );
}
