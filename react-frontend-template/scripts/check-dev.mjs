import { resolveConfig } from 'vite';

// Resolve the actual Vite plugins and environment before a restart stops the previous listener.
const config = await resolveConfig({}, 'serve');
const probe = config.base + 'runtime-config.json';
if (process.argv[2] === '--health') {
  const response = await fetch('http://127.0.0.1:' + config.server.port + probe, {
    signal: AbortSignal.timeout(2500),
  });
  if (!response.ok || response.headers.get('x-app-service') !== 'react-frontend' ||
      response.headers.get('x-app-env') !== 'local' || !response.headers.get('x-app-project')) {
    process.exitCode = 1;
  }
} else {
  process.stdout.write([config.server.host, config.server.port, probe].join(' '));
}
