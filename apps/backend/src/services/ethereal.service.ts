import nodemailer, { Transporter } from 'nodemailer';
import { config } from '../config/env';

class EtherealService {
  private transporter: Transporter | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private accountInfo: { user: string; host: string; port: number; isEthereal: boolean } | null = null;

  async init(): Promise<void> {
    if (this.initialized && this.transporter) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this._doInit();
    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  private async _doInit(): Promise<void> {
    try {
      if (config.smtpUser && config.smtpPass) {
        this.transporter = nodemailer.createTransport({
          host: config.smtpHost,
          port: config.smtpPort,
          secure: config.smtpSecure,
          auth: {
            user: config.smtpUser,
            pass: config.smtpPass,
          },
        });
        this.accountInfo = {
          user: config.smtpUser,
          host: config.smtpHost,
          port: config.smtpPort,
          isEthereal: config.smtpHost.includes('ethereal.email'),
        };
      } else {
        const testAccount = await nodemailer.createTestAccount();
        this.transporter = nodemailer.createTransport({
          host: testAccount.smtp.host,
          port: testAccount.smtp.port,
          secure: testAccount.smtp.secure,
          auth: {
            user: testAccount.user,
            pass: testAccount.pass,
          },
        });
        this.accountInfo = {
          user: testAccount.user,
          host: testAccount.smtp.host,
          port: testAccount.smtp.port,
          isEthereal: true,
        };
      }

      this.initialized = true;
      console.log(
        `✅ SMTP Transport initialized (${this.accountInfo.host}:${this.accountInfo.port}, user: ${this.accountInfo.user})`
      );
    } catch (error) {
      console.error('❌ Failed to initialize SMTP transport:', error);
      throw error;
    }
  }

  async verifyConnection(): Promise<boolean> {
    try {
      if (!this.transporter) {
        await this.init();
      }
      if (!this.transporter) return false;
      await this.transporter.verify();
      return true;
    } catch (error) {
      console.error('❌ SMTP verification failed:', error);
      return false;
    }
  }

  async sendMail(opts: { from: string; to: string; subject: string; html: string }) {
    if (!this.transporter) {
      await this.init();
    }

    if (!this.transporter) {
      throw new Error('SMTP Transporter uninitialized');
    }

    const info = await this.transporter.sendMail({
      from: opts.from,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.html.replace(/<[^>]*>?/gm, ''),
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    return {
      messageId: info.messageId,
      previewUrl: previewUrl || undefined,
    };
  }

  getAccountSummary() {
    return this.accountInfo;
  }
}

export const etherealService = new EtherealService();
