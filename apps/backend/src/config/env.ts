import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

// Load backend-local .env first, then fallback to monorepo root .env without overwriting existing vars
const candidateEnvPaths = [
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../../.env'),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

function parseIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

const defaultDatabaseUrl =
  'mysql://mailengine_user:mailengine_pass@localhost:13306/mailengine_db';

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = defaultDatabaseUrl;
}

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseIntEnv('PORT', 3001),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  databaseUrl: process.env.DATABASE_URL,
  redisHost: process.env.REDIS_HOST || 'localhost',
  redisPort: parseIntEnv('REDIS_PORT', 16379),
  redisPassword: process.env.REDIS_PASSWORD || undefined,
  workerConcurrency: parseIntEnv('WORKER_CONCURRENCY', 5),
  minDelayBetweenSendsMs: parseIntEnv('MIN_DELAY_MS_BETWEEN_SENDS', 1000),
  maxEmailsPerHour: parseIntEnv('MAX_EMAILS_PER_HOUR', 1000),
  maxEmailsPerHourPerSender: parseIntEnv('MAX_EMAILS_PER_HOUR_PER_SENDER', 10),
  jobAttempts: parseIntEnv('EMAIL_JOB_ATTEMPTS', 3),
  jobBackoffMs: parseIntEnv('EMAIL_JOB_BACKOFF_MS', 5000),
  smtpHost: process.env.SMTP_HOST || 'smtp.ethereal.email',
  smtpPort: parseIntEnv('SMTP_PORT', 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  devMode: process.env.DEV_MODE === 'true',
};
