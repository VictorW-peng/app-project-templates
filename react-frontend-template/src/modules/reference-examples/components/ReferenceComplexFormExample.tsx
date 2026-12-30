import { Plus, Save, Send, Trash2 } from 'lucide-react';
import { Alert, Button, DatePicker, Form, Input, InputNumber, Modal, Radio, Space, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';

import {
  referenceApplicationDefaultDraft,
  type ReferenceApplicationDraft,
} from '../model/business-application';

const reservedTitles = new Set(['重复申请', '测试重复']);

export function ReferenceComplexFormExample() {
  const [messageApi, messageContext] = message.useMessage();
  const [form] = Form.useForm<ReferenceApplicationDraft>();
  const [submittedMode, setSubmittedMode] = useState<ReferenceApplicationDraft['submitMode']>();
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const lines = Form.useWatch('lines', form) ?? referenceApplicationDefaultDraft.lines;

  const totalAmount = useMemo(
    () =>
      lines.reduce(
        (total, line) => total + Number(line?.quantity ?? 0) * Number(line?.unitPrice ?? 0),
        0,
      ),
    [lines],
  );

  async function validateTitle(_: unknown, value?: string) {
    const title = value?.trim();
    if (!title) return;
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (reservedTitles.has(title)) {
      throw new Error('申请标题已存在，请更换后重试');
    }
  }

  function submit(mode: ReferenceApplicationDraft['submitMode']) {
    setSubmittedMode(mode);
    form.setFieldValue('submitMode', mode);
    form.submit();
  }

  function saveDraft(values: ReferenceApplicationDraft) {
    const mode = submittedMode ?? values.submitMode;
    messageApi.success(mode === 'review' ? '申请已提交审核' : '草稿已保存');
  }

  function requestReset() {
    if (form.isFieldsTouched()) {
      setDiscardConfirmOpen(true);
      return;
    }
    form.resetFields();
  }

  function discardChanges() {
    setDiscardConfirmOpen(false);
    form.resetFields();
  }

  return (
    <div className="reference-examples__stack">
      {messageContext}
      <Alert
        showIcon
        type="info"
        title="复杂表单样例"
        description="覆盖主表字段、明细行动态增删、字段联动、异步校验、保存草稿、提交审批和脏数据重置确认。"
      />
      <Form<ReferenceApplicationDraft>
        form={form}
        layout="vertical"
        initialValues={referenceApplicationDefaultDraft}
        requiredMark="optional"
        onFinish={saveDraft}
      >
        <div className="reference-examples__form-grid">
          <Form.Item
            name="title"
            label="申请标题"
            validateFirst
            rules={[
              { required: true, message: '请输入申请标题' },
              { min: 4, max: 50, message: '申请标题应为 4 到 50 个字符' },
              { validator: validateTitle },
            ]}
          >
            <Input placeholder="例如：华东仓储自动盘点能力开通" maxLength={50} showCount />
          </Form.Item>
          <Form.Item name="owner" label="申请人" rules={[{ required: true, message: '请输入申请人' }]}>
            <Input maxLength={20} />
          </Form.Item>
          <Form.Item
            name="department"
            label="归属部门"
            rules={[{ required: true, message: '请输入归属部门' }]}
          >
            <Input maxLength={30} />
          </Form.Item>
          <Form.Item
            name="expectedDate"
            label="期望完成日期"
            rules={[{ required: true, message: '请选择期望完成日期' }]}
            getValueFromEvent={(date: dayjs.Dayjs | null) => date?.format('YYYY-MM-DD') ?? ''}
            getValueProps={(value?: string) => ({ value: value ? dayjs(value) : undefined })}
          >
            <DatePicker className="reference-examples__full-width" />
          </Form.Item>
        </div>
        <Form.Item name="submitMode" label="提交方式">
          <Radio.Group
            options={[
              { value: 'draft', label: '保存草稿' },
              { value: 'review', label: '提交审核' },
            ]}
          />
        </Form.Item>
        <Form.List name="lines">
          {(fields, operation) => (
            <div className="reference-examples__line-list">
              <div className="reference-examples__line-list-header">
                <Typography.Text strong>明细行</Typography.Text>
                <Button
                  icon={<Plus size={14} aria-hidden="true" />}
                  onClick={() => operation.add({ name: '', quantity: 1, unitPrice: 0, usage: '' })}
                >
                  增加明细
                </Button>
              </div>
              {fields.map((field) => (
                <div className="reference-examples__line-item" key={field.key}>
                  <Form.Item
                    name={[field.name, 'name']}
                    label="资源名称"
                    rules={[{ required: true, message: '请输入资源名称' }]}
                  >
                    <Input maxLength={40} />
                  </Form.Item>
                  <Form.Item
                    name={[field.name, 'quantity']}
                    label="数量"
                    rules={[{ required: true, type: 'number', min: 1, message: '数量至少为 1' }]}
                  >
                    <InputNumber className="reference-examples__full-width" min={1} max={999} />
                  </Form.Item>
                  <Form.Item
                    name={[field.name, 'unitPrice']}
                    label="单价"
                    rules={[{ required: true, type: 'number', min: 0, message: '单价不能小于 0' }]}
                  >
                    <InputNumber className="reference-examples__full-width" min={0} max={999999} />
                  </Form.Item>
                  <Form.Item
                    name={[field.name, 'usage']}
                    label="用途说明"
                    rules={[{ required: true, message: '请输入用途说明' }]}
                  >
                    <Input maxLength={80} />
                  </Form.Item>
                  <Button
                    aria-label="删除明细"
                    icon={<Trash2 size={14} aria-hidden="true" />}
                    danger
                    disabled={fields.length === 1}
                    onClick={() => operation.remove(field.name)}
                  />
                </div>
              ))}
            </div>
          )}
        </Form.List>
      </Form>
      <div className="reference-examples__form-summary">
        <Typography.Text>预算合计：¥{totalAmount.toLocaleString('zh-CN')}</Typography.Text>
        <Space wrap>
          <Button onClick={requestReset}>重置</Button>
          <Button icon={<Save size={14} aria-hidden="true" />} onClick={() => submit('draft')}>
            保存草稿
          </Button>
          <Button
            type="primary"
            icon={<Send size={14} aria-hidden="true" />}
            onClick={() => submit('review')}
          >
            提交审核
          </Button>
        </Space>
      </div>
      <Modal
        open={discardConfirmOpen}
        title="放弃当前表单内容？"
        okText="放弃修改"
        cancelText="继续编辑"
        okButtonProps={{ danger: true }}
        onCancel={() => setDiscardConfirmOpen(false)}
        onOk={discardChanges}
      >
        当前复杂表单包含未保存修改，重置后主表和明细行都会恢复默认值。
      </Modal>
    </div>
  );
}
