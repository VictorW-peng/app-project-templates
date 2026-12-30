import { Alert, Tabs, Typography } from 'antd';

import { PageHeader } from '../../shared/blocks';
import { ReferenceAsyncTaskExample } from './components/ReferenceAsyncTaskExample';
import { ReferenceBusinessWorkflowExample } from './components/ReferenceBusinessWorkflowExample';
import { ReferenceComplexFormExample } from './components/ReferenceComplexFormExample';
import { ReferenceCrudExample } from './components/ReferenceCrudExample';
import { ReferenceFeedbackExamples } from './components/ReferenceFeedbackExamples';
import { ReferencePermissionErrorMatrix } from './components/ReferencePermissionErrorMatrix';
import { ReferenceConcurrencyExample } from './components/ReferenceConcurrencyExample';
import { ReferencePaginationRecoveryExample } from './components/ReferencePaginationRecoveryExample';
import { ReferenceUploadExample } from './components/ReferenceUploadExample';
import { ReferenceNetworkResilienceExample } from './components/ReferenceNetworkResilienceExample';
import { RuntimeStateContractExample } from './components/RuntimeStateContractExample';
import './reference-examples.css';

export function ReferenceExamplesPage() {
  return (
    <section className="reference-examples">
      <PageHeader
        title="前端业务工程与重控件参考样例"
        description="仅在 local 开发环境注册路由；页面骨架、双主题双密度与 6+6 白盒原语/Agentic 积木请以 /app/design-system 为准，本模块专注演示数据流契约与 Ant Design 重控件工程模式。"
      />
      <Alert
        showIcon
        type="warning"
        title="这是开发参考，不是真实业务"
        description="复制样例时必须替换字段、接口和权限定义，并保留运行时访问、状态反馈、校验和测试模式。"
      />
      <Tabs
        destroyOnHidden
        items={[
          { key: 'crud', label: 'CRUD 黄金样例', children: <ReferenceCrudExample /> },
          {
            key: 'business-workflow',
            label: '业务流程',
            children: <ReferenceBusinessWorkflowExample />,
          },
          {
            key: 'complex-form',
            label: '复杂表单',
            children: <ReferenceComplexFormExample />,
          },
          {
            key: 'permission-error',
            label: '权限异常矩阵',
            children: <ReferencePermissionErrorMatrix />,
          },
          {
            key: 'real-contract',
            label: '后端真实契约',
            children: <RuntimeStateContractExample />,
          },
          { key: 'feedback', label: '页面状态', children: <ReferenceFeedbackExamples /> },
          { key: 'upload', label: '文件上传', children: <ReferenceUploadExample /> },
          { key: 'async-task', label: 'AI 异步任务', children: <ReferenceAsyncTaskExample /> },
          { key: 'pagination-recovery', label: '分页与状态恢复', children: <ReferencePaginationRecoveryExample /> },
          { key: 'concurrency', label: '并发与乐观锁', children: <ReferenceConcurrencyExample /> },
          {
            key: 'network-resilience',
            label: '网络异常与重试',
            children: <ReferenceNetworkResilienceExample />,
          },
        ]}
      />
      <Typography.Paragraph type="secondary" className="reference-examples__footer-note">
        组件 API 以项目固定版本为准：运行 npm run antd:usage、npm run antd:lint，或使用 antd
        --version 6.3.6 --lang zh demo &lt;Component&gt; 查询离线官方示例。
      </Typography.Paragraph>
    </section>
  );
}
