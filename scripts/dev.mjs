import { spawn } from 'node:child_process';
import { once } from 'node:events';
import electron from 'electron';
import { createServer } from 'vite';

const server = await createServer({ server: { host: '127.0.0.1' } });
await server.listen();

const url = server.resolvedUrls.local[0];
const processOptions = {
  env: { ...process.env, V_AMPERE_DEV_URL: url },
  stdio: 'inherit',
};
const desktop = spawn(electron, ['.'], processOptions);
const shutdown = () => desktop.kill();

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

try {
  const [code] = await once(desktop, 'exit');
  process.exitCode = code ?? 0;
} finally {
  process.removeListener('SIGINT', shutdown);
  process.removeListener('SIGTERM', shutdown);
  await server.close();
}
