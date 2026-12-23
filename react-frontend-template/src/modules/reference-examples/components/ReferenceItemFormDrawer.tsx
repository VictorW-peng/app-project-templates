import { Alert, Button, Drawer, Form, Input, Modal, Select, Space } from 'antd';
import { useEffect, useState } from 'react';

import {
  referenceCategoryLabels,
  referenceStatusLabels,
  type ReferenceItem,
  type ReferenceItemDraft,
} from '../model/reference-item';

const emptyDraft: ReferenceItemDraft = {
  name: '',
  category: 'analysis',
  status: 'enabled',
  owner: '',
};

export function ReferenceItemFormDrawer({
  open,
  item,
  submitting,
  errorMessage,
  onClose,
  onSubmit,
}: {
  open: boolean;
  item?: ReferenceItem;
  submitting: boolean;
  errorMessage?: string;
  onClose: () => void;
  onSubmit: (draft: ReferenceItemDraft) => Promise<void>;
}) {
  const [form] = Form.useForm<ReferenceItemDraft>();
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(item ?? emptyDraft);
  }, [form, item, open]);

  function requestClose() {
    if (form.isFieldsTouched()) {
      setDiscardConfirmOpen(true);
      return;
    }
    onClose();
  }

  function discardAndClose() {
    setDiscardConfirmOpen(false);
    form.resetFields();
    onClose();
  }

  return (
    <>
      <Drawer
        open={open}
        title={item ? '编辑应用' : '新增应用'}
        size="min(720px, calc(100vw - 24px))"
        mask={{ closable: false }}
        onClose={requestClose}
        footer={
          <Space className="reference-examples__drawer-actions">
            <Button onClick={requestClose}>取消</Button>
            <Button type="primary" loading={submitting} onClick={() => form.submit()}>
              保存
            </Button>
          </Space>
        }
      >
        {errorMessage ? (
          <Alert
            className="reference-examples__form-error"
            type="error"
            showIcon
            title={errorMessage}
          />
        ) : null}
        <Form<ReferenceItemDraft>
          form={form}
          layout="vertical"
          requiredMark="optional"
          onFinish={onSubmit}
        >
          <Form.Item
            name="name"
            label="应用名称"
            rules={[
              { required: true, message: '请输入应用名称' },
              { min: 2, max: 40, message: '应用名称应为 2 到 40 个字符' },
            ]}
          >
            <Input placeholder="例如：人员在岗监控" maxLength={40} showCount />
          </Form.Item>
          <Form.Item name="category" label="应用分类" rules={[{ required: true }]}>
            <Select
              options={Object.entries(referenceCategoryLabels).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="owner"
            label="负责人"
            rules={[
              { required: true, message: '请输入负责人' },
              { min: 2, max: 20, message: '负责人应为 2 到 20 个字符' },
            ]}
          >
            <Input placeholder="请输入姓名" maxLength={20} />
          </Form.Item>
          <Form.Item name="status" label="状态" rules={[{ required: true }]}>
            <Select
              options={Object.entries(referenceStatusLabels).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
        </Form>
      </Drawer>
      <Modal
        open={discardConfirmOpen}
        title="放弃未保存的修改？"
        okText="放弃修改"
        cancelText="继续编辑"
        okButtonProps={{ danger: true }}
        onCancel={() => setDiscardConfirmOpen(false)}
        onOk={discardAndClose}
      >
        当前表单内容尚未保存，关闭后填写内容将丢失。
      </Modal>
    </>
  );
}
