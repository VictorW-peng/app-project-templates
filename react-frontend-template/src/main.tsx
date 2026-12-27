import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import { createAppRuntime } from './bootstrap/create-app-runtime';
import './styles/tokens.css';
import './styles/global.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root was not found.');
}

const root = createRoot(rootElement);

// 首跳仅由网关处理。前端只在运行时识别后端固定的无参结果地址。
createAppRuntime()
  .then((runtime) => {
    root.render(<App runtime={runtime} />);
  })
  .catch((error: unknown) => {
    root.render(<App startupError={error instanceof Error ? error : new Error('Unknown startup error')} />);
  });
