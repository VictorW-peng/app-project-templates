import {
  ApartmentOutlined,
  MenuOutlined,
  SafetyOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Col, Row, Space, Typography } from 'antd';
import { Link } from 'react-router';

import { ROUTES } from '../../app/routes/route-constants';
import './system.css';

const modules = [
  {
    title: '用户管理',
    description: '维护系统用户、所属部门和账号状态。',
    icon: <TeamOutlined />,
    path: ROUTES.systemUsers,
  },
  {
    title: '角色管理',
    description: '配置角色和数据范围，为角色分配权限。',
    icon: <SafetyOutlined />,
    path: ROUTES.systemRoles,
  },
  {
    title: '部门管理',
    description: '维护组织树和部门层级关系。',
    icon: <ApartmentOutlined />,
    path: ROUTES.systemDepartments,
  },
  {
    title: '菜单权限',
    description: '维护目录、菜单和按钮权限标识。',
    icon: <MenuOutlined />,
    path: ROUTES.systemMenus,
  },
];

export function SystemOverviewPage() {
  return (
    <div className="system-page">
      <header className="system-page__heading">
        <Typography.Title level={2}>系统管理</Typography.Title>
        <Typography.Paragraph type="secondary">
          统一维护组织、账号与访问权限，为业务模块提供稳定的管理基础。
        </Typography.Paragraph>
      </header>
      <Row className="system-page__module-grid" gutter={[16, 16]}>
        {modules.map((item) => (
          <Col key={item.path} xs={24} sm={12} xl={6}>
            <Link className="system-module-link" to={item.path}>
              <span className="system-module-link__icon" aria-hidden="true">
                {item.icon}
              </span>
              <Space orientation="vertical" size={2}>
                <Typography.Text strong>{item.title}</Typography.Text>
                <Typography.Text type="secondary">{item.description}</Typography.Text>
              </Space>
            </Link>
          </Col>
        ))}
      </Row>
    </div>
  );
}
