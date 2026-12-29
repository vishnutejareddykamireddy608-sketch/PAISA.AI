import { Router } from 'express';
import { getPublicSarvamStatus } from '../config/env.ts';
import type { ApiSuccessBody } from '../types/api.ts';

const healthRouter = Router();

/**
 * GET /api/health
 * Safe readiness check exposing non-secret backend and Sarvam configuration flags only.
 */
healthRouter.get('/', (_req, res) => {
  const payload: ApiSuccessBody<{
    status: 'ok';
    service: string;
    timestamp: string;
    sarvam: ReturnType<typeof getPublicSarvamStatus>;
  }> = {
    success: true,
    data: {
      status: 'ok',
      service: 'paisa-ai-backend',
      timestamp: new Date().toISOString(),
      sarvam: getPublicSarvamStatus(),
    },
    requestId: res.locals.requestId as string | undefined,
  };
  res.status(200).json(payload);
});

export { healthRouter };
