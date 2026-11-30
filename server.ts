import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/apiApp';
import { config } from './server/config';

async function startServer(): Promise<void> {
  const app = createApiApp();

  if (config.nodeEnv !== 'production') {
    app.get('/bolo-bill.zip', (_req, res) => {
      const zipPath = '/tmp/bolo-bill.zip';
      if (!fs.existsSync(zipPath)) {
        res.status(404).send('Archive not found');
        return;
      }
      res.download(zipPath, 'bolo-bill.zip');
    });

    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`Bolo-Bill server listening on http://localhost:${config.port} (MOCK_AI=${config.mockAi ? 1 : 0})`);
  });
}

startServer();
