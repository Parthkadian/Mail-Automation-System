import Redis, { RedisOptions } from 'ioredis';
import { config } from '../config/env';

export function getRedisOptions(): RedisOptions {
  return {
    host: config.redisHost,
    port: config.redisPort,
    ...(config.redisPassword ? { password: config.redisPassword } : {}),
    maxRetriesPerRequest: null,
  };
}

export function createRedisClient(): Redis {
  return new Redis(getRedisOptions());
}
