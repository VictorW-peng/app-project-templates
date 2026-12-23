import { Alert, Tabs, Typography } from 'antd';

import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { ReferenceAsyncTaskExample } from './components/ReferenceAsyncTaskExample';
import { ReferenceCrudExample } from './components/ReferenceCrudExample';
import { ReferenceFeedbackExamples } from './components/ReferenceFeedbackExamples';
import { ReferenceUploadExample } from './components/ReferenceUploadExample';
import { RuntimeStateContractExample } from './components/RuntimeStateContractExample';
import './reference-examples.css';

export function ReferenceExamplesPage() {
  return (
    <section className="reference-examples">
      <PageHeader
        title="Ant Design 业务参考样例"
        description="供开发人员和代码 Agent 查找标准实现，仅在 local 开发环境注册路由。"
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
            key: 'real-contract',
            label: '真实 FastAPI 契约',
            children: <RuntimeStateContractExample />,
          },
          { key: 'feedback', label: '页面状态', children: <ReferenceFeedbackExamples /> },
          { key: 'upload', label: '文件上传', children: <ReferenceUploadExample /> },
          { key: 'async-task', label: 'AI 异步任务', children: <ReferenceAsyncTaskExample /> },
        ]}
      />
      <Typography.Paragraph type="secondary" className="reference-examples__footer-note">
        组件 API 以项目固定版本为准：运行 npm run antd:usage、npm run antd:lint，或使用 antd
        --version 6.3.6 --lang zh demo &lt;Component&gt; 查询离线官方示例。
      </Typography.Paragraph>
    </section>
  );
}
