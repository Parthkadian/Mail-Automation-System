import { config } from './config/env';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { etherealService } from './services/ethereal.service';
import { runServerRecoveryAudit } from './services/recovery.service';
import { createEmailWorker } from './queue/email.worker';
import { emailQueue } from './queue/email.queue';
import { rateLimiterService } from './services/rate-limiter.service';

async function bootstrap() {
  console.log('🚀 Bootstrapping MailEngine — Enterprise Email Scheduling System...');
  console.log(`   Port: ${config.port}`);
  console.log(`   Worker Concurrency: ${config.workerConcurrency}`);
  console.log(`   Email Send Delay: ${config.minDelayBetweenSendsMs}ms`);
  console.log(`   Per-Sender Hourly Limit: ${config.maxEmailsPerHourPerSender}`);
  console.log(`   Dev Mode: ${config.devMode}`);

  // 1. Verify MySQL & Redis connectivity
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    console.log('✅ MySQL database connection verified.');
  } catch (err) {
    console.error(
      `❌ Cannot connect to MySQL (${config.databaseUrl.replace(/:[^:@]+@/, ':***@')}). Start Docker Desktop and run "docker-compose up -d" + "npm run prisma:push".`
    );
    throw err;
  }

  try {
    const redisOk = await rateLimiterService.ping();
    if (!redisOk) {
      throw new Error('Redis ping failed');
    }
    console.log(`✅ Redis connection verified (${config.redisHost}:${config.redisPort}).`);
  } catch (err) {
    console.error(
      `❌ Cannot connect to Redis at ${config.redisHost}:${config.redisPort}. Start Docker Desktop and run "docker-compose up -d".`
    );
    throw err;
  }

  // 2. Initialize Ethereal / SMTP transport
  await etherealService.init();

  // 3. Audit DB vs BullMQ and recover orphaned/stalled jobs
  await runServerRecoveryAudit();

  // 4. Start BullMQ Worker
  const worker = createEmailWorker();
  console.log('⚙️ BullMQ Worker initialized and listening for jobs.');

  // 5. Create and launch Express HTTP Server
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`🌐 MailEngine API running at http://localhost:${config.port}`);
  });

  // Graceful Shutdown Handler
  const shutdown = async (signal: string) => {
    console.log(`\n🛑 Received ${signal}. Shutting down MailEngine gracefully...`);

    server.close(() => {
      console.log('   HTTP Server closed.');
    });

    await worker.close();
    console.log('   BullMQ Worker closed.');

    await emailQueue.close();
    console.log('   BullMQ Queue closed.');

    await rateLimiterService.close();
    console.log('   RateLimiter Redis connection closed.');

    await prisma.$disconnect();
    console.log('   Prisma DB disconnected.');

    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('💥 Fatal error during MailEngine bootstrap:', err);
  process.exit(1);
});
