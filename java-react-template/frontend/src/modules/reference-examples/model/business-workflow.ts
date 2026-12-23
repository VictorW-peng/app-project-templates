export type ReferenceWorkflowStatus = 'draft' | 'pending' | 'approved' | 'rejected';
export type ReferenceWorkflowRisk = 'low' | 'medium' | 'high';

export interface ReferenceWorkflowCase {
  id: string;
  title: string;
  applicant: string;
  department: string;
  amount: number;
  status: ReferenceWorkflowStatus;
  risk: ReferenceWorkflowRisk;
  submittedAt: string;
  remark: string;
}

export interface ReferenceWorkflowFilter {
  keyword: string;
  status: ReferenceWorkflowStatus | 'all';
  risk: ReferenceWorkflowRisk | 'all';
}

export const referenceWorkflowStatusLabels: Record<ReferenceWorkflowStatus, string> = {
  draft: '草稿',
  pending: '待审核',
  approved: '已通过',
  rejected: '已驳回',
};

export const referenceWorkflowRiskLabels: Record<ReferenceWorkflowRisk, string> = {
  low: '低风险',
  medium: '中风险',
  high: '高风险',
};

export const referenceWorkflowCases: ReferenceWorkflowCase[] = [
  {
    id: 'case-1001',
    title: '华东仓储自动盘点能力开通',
    applicant: '林启明',
    department: '供应链中心',
    amount: 128000,
    status: 'pending',
    risk: 'medium',
    submittedAt: '2026-08-16T08:30:00.000Z',
    remark: '涉及仓库设备接口，需要确认夜间批处理窗口。',
  },
  {
    id: 'case-1002',
    title: '售后知识库大模型问答试点',
    applicant: '邵雨',
    department: '客户成功部',
    amount: 86000,
    status: 'approved',
    risk: 'low',
    submittedAt: '2026-08-14T03:10:00.000Z',
    remark: '仅接入脱敏 FAQ 和标准工单，不包含客户私密附件。',
  },
  {
    id: 'case-1003',
    title: '合同风险识别扩展到 Oracle 业务库',
    applicant: '周远',
    department: '法务部',
    amount: 196000,
    status: 'pending',
    risk: 'high',
    submittedAt: '2026-08-12T10:20:00.000Z',
    remark: '需要后端通过业务接口编排，前端不得直接连接 Oracle。',
  },
  {
    id: 'case-1004',
    title: '生产日报自动生成流程',
    applicant: '顾清',
    department: '制造运营部',
    amount: 73000,
    status: 'rejected',
    risk: 'medium',
    submittedAt: '2026-08-10T01:45:00.000Z',
    remark: '缺少异常数据复核人，退回补充审批链路。',
  },
  {
    id: 'case-1005',
    title: '财务凭证影像检索',
    applicant: '许诺',
    department: '财务共享中心',
    amount: 142000,
    status: 'draft',
    risk: 'high',
    submittedAt: '2026-08-09T06:15:00.000Z',
    remark: '尚未完成敏感字段范围确认。',
  },
];
