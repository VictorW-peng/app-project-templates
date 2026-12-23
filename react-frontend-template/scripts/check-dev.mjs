import { resolveConfig } from 'vite';

// Resolve the actual Vite plugins and environment before a restart stops the previous listener.
const config = await resolveConfig({}, 'serve');
if (config.server.host !== process.env.FRONTEND_HOST ||
    config.server.port !== Number(process.env.FRONTEND_PORT)) {
  throw new Error('Controller and Vite listener configuration differ.');
}
process.stdout.write(`${config.base}runtime-config.json`);
