import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { serverEnv } from './server/config/env.ts';
import { apiNotFoundHandler, errorHandler } from './server/middleware/errorHandler.ts';
import { apiCorsGuard, apiSecurityHeaders } from './server/middleware/security.ts';
import { healthRouter } from './server/routes/healthRoutes.ts';
import { voiceRouter } from './server/routes/voiceRoutes.ts';

/**
 * PAISA.AI Full-Stack Express Entry Point
 * ---------------------------------------
 * - Serves `/api/*` backend routes for Sarvam AI voice & financial services.
 * - Mounts Vite middlewares in development so frontend + backend run together on port 3000.
 * - Serves compiled static assets from `dist/` in production.
 */
async function startServer(): Promise<void> {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers, request correlation IDs, and strict CORS for all API routes
  app.use('/api', apiSecurityHeaders);
  app.use('/api', apiCorsGuard);

  // Modular API routers
  app.use('/api/health', healthRouter);
  app.use('/api/voice', voiceRouter);

  // Predictable JSON 404 for unknown `/api/*` routes
  app.use('/api', apiNotFoundHandler);

  // Frontend serving (Vite dev middleware in development, static `dist/` in production)
  if (!serverEnv.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexPath = path.join(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(indexPath);
      });
    }
  }

  // Centralized error handler (must remain last)
  app.use(errorHandler);

  app.listen(serverEnv.port, serverEnv.host, () => {
    console.log(
      `PAISA.AI server listening on http://localhost:${serverEnv.port} (${serverEnv.nodeEnv})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start PAISA.AI server:', err);
  process.exit(1);
});
