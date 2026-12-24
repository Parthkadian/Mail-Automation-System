import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import {
  scheduleEmailsHandler,
  getScheduledEmailsHandler,
  getSentEmailsHandler,
  getStatsHandler,
  getCampaignsHandler,
  getSendersHandler,
  createSenderHandler,
} from './controllers/email.controller';
import { config } from './config/env';
import { prisma } from './lib/prisma';
import { rateLimiterService } from './services/rate-limiter.service';
import { etherealService } from './services/ethereal.service';

export function createApp() {
  const app = express();

  const allowedOrigins = config.corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins.includes('*') ? '*' : allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));

  // Health check verifying MySQL, Redis, and SMTP availability
  const healthHandler = async (_req: Request, res: Response) => {
    const checks = {
      database: false,
      redis: false,
      smtp: Boolean(etherealService.getAccountSummary()),
    };

    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.database = true;
    } catch {
      checks.database = false;
    }

    try {
      checks.redis = await rateLimiterService.ping();
    } catch {
      checks.redis = false;
    }

    const healthy = checks.database && checks.redis;
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      service: 'MailEngine API',
      timestamp: new Date().toISOString(),
      checks,
      config: {
        port: config.port,
        perSenderHourlyLimit: config.maxEmailsPerHourPerSender,
        minDelayMsBetweenSends: config.minDelayBetweenSendsMs,
        workerConcurrency: config.workerConcurrency,
      },
    });
  };

  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  // Campaign & Email API Routes
  app.post('/api/emails/schedule', scheduleEmailsHandler);
  app.get('/api/emails/scheduled', getScheduledEmailsHandler);
  app.get('/api/emails/sent', getSentEmailsHandler);
  app.get('/api/emails/stats', getStatsHandler);
  app.get('/api/campaigns', getCampaignsHandler);
  app.get('/api/senders', getSendersHandler);
  app.post('/api/senders', createSenderHandler);

  // Centralized Error Handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled API error:', err);
    res.status(500).json({
      success: false,
      error: config.nodeEnv === 'production' ? 'Internal server error' : err.message,
    });
  });

  return app;
}
