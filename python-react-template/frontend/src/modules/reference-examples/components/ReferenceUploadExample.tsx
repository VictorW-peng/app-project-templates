import { InboxOutlined } from '@ant-design/icons';
import { Alert, Card, List, Typography, Upload, type UploadFile, type UploadProps } from 'antd';
import { useState } from 'react';

const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
const maxFileSize = 2 * 1024 * 1024;

export function ReferenceUploadExample() {
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [errorMessage, setErrorMessage] = useState<string>();

  const beforeUpload: UploadProps['beforeUpload'] = (file) => {
    setErrorMessage(undefined);
    if (!allowedTypes.has(file.type)) {
      setErrorMessage('仅支持 PNG、JPG 或 WEBP 图片。');
      return Upload.LIST_IGNORE;
    }
    if (file.size > maxFileSize) {
      setErrorMessage('图片大小不能超过 2 MB。');
      return Upload.LIST_IGNORE;
    }
    return false;
  };

  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="info"
        title="离线上传样例"
        description="该示例阻止浏览器自动上传。真实业务应在校验后通过 runtime.apiClient 提交，并展示进度和服务端错误。"
      />
      <Card>
        {errorMessage ? (
          <Alert
            className="reference-examples__form-error"
            showIcon
            type="error"
            title={errorMessage}
          />
        ) : null}
        <Upload.Dragger
          multiple={false}
          accept=".png,.jpg,.jpeg,.webp"
          fileList={fileList}
          beforeUpload={beforeUpload}
          onChange={({ fileList: nextFileList }) => setFileList(nextFileList.slice(-1))}
          onRemove={() => {
            setFileList([]);
            setErrorMessage(undefined);
          }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽图片到此区域</p>
          <p className="ant-upload-hint">支持 PNG、JPG、WEBP，单个文件不超过 2 MB</p>
        </Upload.Dragger>
      </Card>
      <List
        bordered
        header={<Typography.Text strong>实现检查点</Typography.Text>}
        dataSource={[
          '上传前校验格式和大小',
          '上传中展示进度并禁止重复提交',
          '成功后回显文件名或缩略图',
          '失败时展示可理解的业务错误',
          '不得依赖公网存储、字体或图标资源',
        ]}
        renderItem={(item) => <List.Item>{item}</List.Item>}
      />
    </div>
  );
}
