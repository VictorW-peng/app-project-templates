import { resolveConfig } from 'vite';

// Resolve the actual Vite plugins and environment before a restart stops the previous listener.
const config = await resolveConfig({}, 'serve');
process.stdout.write([config.server.host, config.server.port, config.base + 'runtime-config.json'].join(' '));
