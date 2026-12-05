import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { attachAuth, verifyCsrfOrigin } from './server/middleware.ts';
import { publicRouter } from './server/routes/public.ts';
import { studentRouter } from './server/routes/student.ts';
import { lecturerRouter } from './server/routes/lecturer.ts';
import { adminRouter } from './server/routes/admin.ts';
import { getDb } from './server/store.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  // Initialize database seed on boot
  getDb();

  app.set('trust proxy', true);
  app.use(express.json({ limit: '6mb' }));
  app.use(cookieParser());
  app.use(attachAuth);
  app.use(verifyCsrfOrigin);

  app.use('/api/v1', publicRouter);
  app.use('/api/v1', studentRouter);
  app.use('/api/v1', lecturerRouter);
  app.use('/api/v1', adminRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API route not found.' } });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JAMS Connect running at http://localhost:${PORT}`);
  });
}

startServer();
