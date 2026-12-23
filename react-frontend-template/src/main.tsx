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

createAppRuntime()
  .then((runtime) => {
    root.render(<App runtime={runtime} />);
  })
  .catch((error: unknown) => {
    root.render(<App startupError={error instanceof Error ? error : new Error('Unknown startup error')} />);
  });
