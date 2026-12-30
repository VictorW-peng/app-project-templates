import { Inbox, RefreshCw } from 'lucide-react';
import {
  Alert,
  Button,
  Card,
  List,
  Progress,
  Space,
  Tag,
  Typography,
  Upload,
  type UploadFile,
  type UploadProps,
} from 'antd';
import { useRef, useState } from 'react';

type UploadState = 'idle' | 'uploading' | 'success' | 'error' | 'cancelled';

interface MockUploadResult {
  url: string;
  fileName: string;
  requestId: string;
}

function createUploadRequestId(): string {
  return `upload-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function mockUpload(
  file: UploadFile,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
): Promise<MockUploadResult> {
  const requestId = createUploadRequestId();
  let percent = 0;
  return new Promise((resolve, reject) => {
    const timer = window.setInterval(() => {
      if (signal.aborted) {
        window.clearInterval(timer);
        reject(new DOMException('Upload cancelled', 'AbortError'));
        return;
      }
      const speed = 10 + Math.floor(Math.random() * 20);
      percent = Math.min(percent + speed, 100);
      onProgress(percent);
      if (percent >= 100) {
        window.clearInterval(timer);
        if (file.name.toLowerCase().includes('fail')) {
          reject(new Error('upload_service_error'));
        } else {
          resolve({
            requestId,
            fileName: file.name,
            url: `mock://assets/${requestId}/${encodeURIComponent(file.name)}`,
          });
        }
      }
    }, 180);

    signal.addEventListener(
      'abort',
      () => {
        window.clearInterval(timer);
        reject(new DOMException('Upload cancelled', 'AbortError'));
      },
      { once: true },
    );
  });
}

const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
const maxFileSize = 2 * 1024 * 1024;

export function ReferenceUploadExample() {
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [errorMessage, setErrorMessage] = useState<string>();
  const [uploadState, setUploadState] = useState<UploadState>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [requestId, setRequestId] = useState<string>();
  const [uploadError, setUploadError] = useState<string>();
  const [uploadSuccessUrl, setUploadSuccessUrl] = useState<string>();
  const abortRef = useRef<AbortController | null>(null);
  const previewUrlsRef = useRef(new Set<string>());
  const previewUrl = fileList[0]?.thumbUrl ?? undefined;

  const beforeUpload: UploadProps['beforeUpload'] = (file) => {
    setErrorMessage(undefined);
    setUploadError(undefined);
    setUploadSuccessUrl(undefined);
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

  function handleRemove() {
    setFileList([]);
    setUploadState('idle');
    setUploadProgress(0);
    setRequestId(undefined);
    setUploadError(undefined);
    setUploadSuccessUrl(undefined);
    for (const url of previewUrlsRef.current) {
      window.URL.revokeObjectURL(url);
    }
    previewUrlsRef.current.clear();
    abortRef.current?.abort();
  }

  async function startUpload() {
    const current = fileList.at(-1);
    if (!current || uploadState === 'uploading') return;
    setUploadState('uploading');
    setUploadProgress(0);
    setUploadError(undefined);
    setUploadSuccessUrl(undefined);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await mockUpload(current, controller.signal, (percent) => {
        setUploadProgress(percent);
      });
      if (controller.signal.aborted) return;
      setRequestId(result.requestId);
      setUploadSuccessUrl(result.url);
      setUploadState('success');
      setUploadProgress(100);
      setFileList((currentList) =>
        currentList.map((item) =>
          item.uid === current.uid ? { ...item, status: 'done', thumbUrl: current.thumbUrl } : item,
        ),
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setUploadState('cancelled');
        setUploadError('上传已取消。');
        return;
      }
      setUploadState('error');
      setUploadError(
        error instanceof Error
          ? '上传失败，请检查文件名或稍后重试。'
          : '上传服务异常，请稍后重试。',
      );
    }
  }

  function cancelUpload() {
    abortRef.current?.abort();
  }

  function retryUpload() {
    setUploadState('idle');
    startUpload();
  }

  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="info"
        title="离线上传样例"
        description="该示例阻止浏览器自动上传。真实业务应在校验后通过 runtime.apiClient 提交，并展示进度和服务端错误。"
      />
      <Card>
        {uploadSuccessUrl ? (
          <Alert
            className="reference-examples__form-error"
            showIcon
            type="success"
            title="上传成功"
            description={`已完成：${uploadSuccessUrl} ${requestId ? `（requestId: ${requestId}）` : ''}`}
          />
        ) : null}
        {uploadError ? (
          <Alert
            className="reference-examples__form-error"
            showIcon
            type="error"
            title="上传失败"
            description={uploadError}
          />
        ) : null}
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
          onChange={({ fileList: nextFileList }) => {
            const next = nextFileList.slice(-1).map((item) => {
              if (item.originFileObj && !item.thumbUrl) {
                const existingUrl = fileList[0]?.thumbUrl;
                if (existingUrl) {
                  previewUrlsRef.current.delete(existingUrl);
                  window.URL.revokeObjectURL(existingUrl);
                }
                const url = window.URL.createObjectURL(item.originFileObj);
                previewUrlsRef.current.add(url);
                return { ...item, thumbUrl: url };
              }
              return item;
            });
            setFileList(next);
          }}
          onRemove={handleRemove}
        >
          <p className="ant-upload-drag-icon">
            <Inbox size={36} aria-hidden="true" />
          </p>
          <p className="ant-upload-text">点击或拖拽图片到此区域</p>
          <p className="ant-upload-hint">支持 PNG、JPG、WEBP，单个文件不超过 2 MB</p>
        </Upload.Dragger>
        <Space direction="vertical" className="reference-examples__full-width reference-examples__upload-tools">
          <Space wrap>
            <Button
              type="primary"
              disabled={!fileList.length || uploadState === 'uploading'}
              loading={uploadState === 'uploading'}
              onClick={startUpload}
            >
              开始上传
            </Button>
            <Button danger disabled={uploadState !== 'uploading'} onClick={cancelUpload}>
              取消上传
            </Button>
            <Button
              icon={<RefreshCw size={14} aria-hidden="true" />}
              disabled={uploadState !== 'error'}
              onClick={retryUpload}
            >
              重试
            </Button>
          </Space>
          {uploadState === 'uploading' ? (
            <Progress percent={uploadProgress} status="active" />
          ) : null}
          {previewUrl ? <img src={previewUrl} alt="上传预览" width={88} height={88} /> : null}
          {fileList[0] ? (
            <Space size="small" wrap>
              <Tag
                color={
                  uploadState === 'success'
                    ? 'success'
                    : uploadState === 'error'
                      ? 'error'
                      : uploadState === 'uploading'
                        ? 'processing'
                        : 'default'
                }
              >
                {uploadState === 'idle'
                  ? '待上传'
                  : uploadState === 'uploading'
                    ? '上传中'
                    : uploadState === 'success'
                      ? '已上传'
                      : uploadState === 'error'
                        ? '上传失败'
                        : '已取消'}
              </Tag>
              <Typography.Text type="secondary">
                文件：{fileList[0].name}（{Math.round((fileList[0].size ?? 0) / 1024)} KB）
              </Typography.Text>
            </Space>
          ) : null}
        </Space>
      </Card>
      <List
        bordered
        header={<Typography.Text strong>实现检查点</Typography.Text>}
        dataSource={[
          '上传前校验格式和大小',
          '上传中展示进度并禁止重复提交',
          '支持请求取消和重试',
          '成功后回显文件名与预览',
          '失败时展示可理解的业务错误',
          '不得依赖公网存储、字体或图标资源',
        ]}
        renderItem={(item) => <List.Item>{item}</List.Item>}
      />
    </div>
  );
}
