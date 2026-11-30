import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { buildRateAlertEmail, RateAlertEmailParams } from './rate-alert-email';

const MAILJET_SEND_URL = 'https://api.mailjet.com/v3.1/send';

@Injectable()
export class MailService {
  constructor(private readonly configService: ConfigService) {}

  async sendInvitation(params: {
    to: string;
    firstName: string;
    link: string;
    expiresInDays: number;
  }): Promise<void> {
    const { to, firstName, link, expiresInDays } = params;
    const publicKey = this.configService.get<string>('MJ_APIKEY_PUBLIC');
    const privateKey = this.configService.get<string>('MJ_APIKEY_PRIVATE');
    const sender = this.configService.get<string>('SENDER_EMAIL');

    if (!publicKey || !privateKey || !sender) {
      throw new Error('Mailjet is not configured');
    }

    const response = await fetch(MAILJET_SEND_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${publicKey}:${privateKey}`).toString('base64')}`,
      },
      body: JSON.stringify({
        Messages: [
          {
            From: { Email: sender, Name: 'Real Estate' },
            To: [{ Email: to, Name: firstName }],
            Subject: 'You have been invited',
            HTMLPart: `<p>Hi ${escapeHtml(firstName)},</p><p>You have been invited. <a href="${escapeHtml(link)}">Set your password</a> to get started. The link works once and expires in ${expiresInDays} days.</p>`,
            TextPart: `Hi ${firstName}, you have been invited. Set your password here: ${link} (works once, expires in ${expiresInDays} days).`,
          },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      throw new Error(`Mailjet responded with ${response.status}`);
    }
  }

  async sendRateAlert(
    params: RateAlertEmailParams & { to: string },
  ): Promise<void> {
    const publicKey = this.configService.get<string>('MJ_APIKEY_PUBLIC');
    const privateKey = this.configService.get<string>('MJ_APIKEY_PRIVATE');
    const sender = this.configService.get<string>('SENDER_EMAIL');

    if (!publicKey || !privateKey || !sender) {
      throw new Error('Mailjet is not configured');
    }

    const { subject, html, text } = buildRateAlertEmail(params);
    const response = await fetch(MAILJET_SEND_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${publicKey}:${privateKey}`).toString('base64')}`,
      },
      body: JSON.stringify({
        Messages: [
          {
            From: { Email: sender, Name: 'Real Estate' },
            To: [{ Email: params.to, Name: params.firstName }],
            Subject: subject,
            HTMLPart: html,
            TextPart: text,
          },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      throw new Error(`Mailjet responded with ${response.status}`);
    }
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
