import axios from 'axios';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface SenderQuota {
  senderId: string;
  sentThisHour: number;
  hourlyLimit: number;
  remaining: number;
  resetsAt: string;
}

export interface SenderRecord {
  id: string;
  name: string;
  email: string;
  smtpIdentity?: string | null;
  isActive: boolean;
  hourlyQuota?: SenderQuota;
}

export interface SenderStatRecord extends SenderRecord {
  pending: number;
  processing: number;
  sent: number;
  failed: number;
  hourlyQuota: SenderQuota;
}

export interface CampaignRecord {
  id: string;
  name: string;
  subject: string;
  scheduledAt: string;
  status: 'SCHEDULED' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL_FAILURE' | 'FAILED' | 'CANCELLED';
  multiSenderMode: string;
  delayBetweenEmailsMs: number;
  totalRecipients: number;
  validRecipients: number;
  invalidRecipients: number;
  invalidEmails: string[];
  createdByEmail?: string | null;
  createdAt: string;
  counts: {
    pending: number;
    processing: number;
    sent: number;
    failed: number;
    cancelled: number;
    totalScheduled: number;
    completed: number;
    progressPercent: number;
  };
}

export interface DashboardStats {
  totalCampaigns: number;
  activeCampaigns: number;
  completedCampaigns: number;
  totalEmails: number;
  totalScheduled: number;
  scheduled: number;
  pending: number;
  processing: number;
  sent: number;
  failed: number;
  sendersCount: number;
  config?: {
    hourlyLimitPerSender: number;
    minDelayMs: number;
    workerConcurrency: number;
  };
  senderStats: SenderStatRecord[];
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
  checks: {
    database: boolean;
    redis: boolean;
    smtp: boolean;
  };
  config: {
    port: number;
    perSenderHourlyLimit: number;
    minDelayMsBetweenSends: number;
    workerConcurrency: number;
  };
}
