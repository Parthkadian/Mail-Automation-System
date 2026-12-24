import Redis from 'ioredis';
import { config } from '../config/env';
import { createRedisClient } from '../lib/redis';

export interface RateLimitCheckResult {
  allowed: boolean;
  delayMs?: number;
  reason?: string;
  senderCount?: number;
  senderLimit?: number;
  globalCount?: number;
  globalLimit?: number;
}

export interface SenderQuotaStatus {
  senderId: string;
  sentThisHour: number;
  hourlyLimit: number;
  remaining: number;
  resetsAt: string;
}

/**
 * Atomic Lua script:
 * Checks both per-sender and optional global limits BEFORE incrementing either counter.
 * Guarantees multiple concurrent workers cannot bypass the limit or pollute global counters
 * when a single sender is throttled. Sets key expiration atomically on first increment.
 */
const CHECK_AND_INCREMENT_LUA = `
local senderKey = KEYS[1]
local globalKey = KEYS[2]
local senderLimit = tonumber(ARGV[1])
local globalLimit = tonumber(ARGV[2])
local ttlSeconds = tonumber(ARGV[3])

local currentSender = tonumber(redis.call('GET', senderKey) or '0')
local currentGlobal = tonumber(redis.call('GET', globalKey) or '0')

if currentSender >= senderLimit then
  return {0, 'sender', currentSender, currentGlobal}
end

if globalLimit > 0 and currentGlobal >= globalLimit then
  return {0, 'global', currentSender, currentGlobal}
end

local newSender = redis.call('INCR', senderKey)
if newSender == 1 then
  redis.call('EXPIRE', senderKey, ttlSeconds)
end

local newGlobal = redis.call('INCR', globalKey)
if newGlobal == 1 then
  redis.call('EXPIRE', globalKey, ttlSeconds)
end

return {1, 'ok', newSender, newGlobal}
`;

export class RateLimiterService {
  private redis: Redis;

  constructor(redisClient?: Redis) {
    this.redis = redisClient ?? createRedisClient();
    this.redis.on('error', (err) => {
      console.error('[RateLimiter] Redis connection error:', err.message);
    });
  }

  private getCurrentHourKey(now: Date = new Date()): string {
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(
      now.getUTCDate()
    ).padStart(2, '0')}-${String(now.getUTCHours()).padStart(2, '0')}`;
  }

  private getNextHourResetDate(now: Date = new Date()): Date {
    const nextHour = new Date(now);
    nextHour.setUTCHours(now.getUTCHours() + 1, 0, 0, 0);
    return nextHour;
  }

  private getMsUntilNextHour(now: Date = new Date()): number {
    const nextHour = this.getNextHourResetDate(now);
    return Math.max(1000, nextHour.getTime() - now.getTime());
  }

  private getSenderKey(senderId: string, hourKey: string): string {
    return `mailengine:rate_limit:sender:${senderId}:${hourKey}`;
  }

  private getGlobalKey(hourKey: string): string {
    return `mailengine:rate_limit:global:${hourKey}`;
  }

  async ping(): Promise<boolean> {
    const res = await this.redis.ping();
    return res === 'PONG';
  }

  async checkAndIncrement(
    senderId: string,
    globalLimit: number = config.maxEmailsPerHour,
    senderLimit: number = config.maxEmailsPerHourPerSender
  ): Promise<RateLimitCheckResult> {
    const now = new Date();
    const hourKey = this.getCurrentHourKey(now);
    const senderKey = this.getSenderKey(senderId, hourKey);
    const globalKey = this.getGlobalKey(hourKey);
    const msUntilNextHour = this.getMsUntilNextHour(now);
    // Add 5-second buffer to TTL so counters outlive the exact hour boundary cleanly
    const ttlSeconds = Math.max(10, Math.ceil(msUntilNextHour / 1000) + 5);

    const rawResult = (await this.redis.eval(
      CHECK_AND_INCREMENT_LUA,
      2,
      senderKey,
      globalKey,
      String(senderLimit),
      String(globalLimit),
      String(ttlSeconds)
    )) as [number, string, number, number];

    const [allowedFlag, reasonCode, senderCount, globalCount] = rawResult;

    if (allowedFlag === 1) {
      return {
        allowed: true,
        senderCount,
        senderLimit,
        globalCount,
        globalLimit,
      };
    }

    const reason =
      reasonCode === 'sender'
        ? `Sender hourly limit (${senderLimit}/hr) reached for sender ${senderId}`
        : `Global hourly limit (${globalLimit}/hr) reached`;

    return {
      allowed: false,
      delayMs: msUntilNextHour,
      reason,
      senderCount,
      senderLimit,
      globalCount,
      globalLimit,
    };
  }

  async getSenderQuota(senderId: string): Promise<SenderQuotaStatus> {
    const now = new Date();
    const hourKey = this.getCurrentHourKey(now);
    const senderKey = this.getSenderKey(senderId, hourKey);
    const rawCount = await this.redis.get(senderKey);
    const sentThisHour = rawCount ? parseInt(rawCount, 10) : 0;
    const hourlyLimit = config.maxEmailsPerHourPerSender;

    return {
      senderId,
      sentThisHour,
      hourlyLimit,
      remaining: Math.max(0, hourlyLimit - sentThisHour),
      resetsAt: this.getNextHourResetDate(now).toISOString(),
    };
  }

  async getSendersQuotaMap(senderIds: string[]): Promise<Record<string, SenderQuotaStatus>> {
    if (senderIds.length === 0) return {};
    const now = new Date();
    const hourKey = this.getCurrentHourKey(now);
    const resetsAt = this.getNextHourResetDate(now).toISOString();
    const hourlyLimit = config.maxEmailsPerHourPerSender;

    const keys = senderIds.map((id) => this.getSenderKey(id, hourKey));
    const values = await this.redis.mget(...keys);

    const map: Record<string, SenderQuotaStatus> = {};
    senderIds.forEach((id, idx) => {
      const sentThisHour = values[idx] ? parseInt(values[idx] as string, 10) : 0;
      map[id] = {
        senderId: id,
        sentThisHour,
        hourlyLimit,
        remaining: Math.max(0, hourlyLimit - sentThisHour),
        resetsAt,
      };
    });

    return map;
  }

  async close(): Promise<void> {
    await this.redis.quit();
  }
}

export const rateLimiterService = new RateLimiterService();
