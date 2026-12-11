/**
 * Sends email through SMTP (nodemailer). With no SMTP_HOST, email is off and messages are
 * dropped silently, so local development needs no mail server. Sending never fails the
 * action that triggered it: errors are logged.
 */
import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { logger } from './logger';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

interface MailSender {
  sendMail(message: MailMessage & { from: string }): Promise<unknown>;
}

let sender: MailSender | null | undefined;
let from = '';

function activeSender(): MailSender | null {
  if (sender !== undefined) return sender;
  const config = env();
  from = config.MAIL_FROM ?? config.SMTP_USER ?? 'GeekOS <no-reply@localhost>';
  sender = config.SMTP_HOST
    ? nodemailer.createTransport({
        host: config.SMTP_HOST,
        port: config.SMTP_PORT,
        secure: config.SMTP_SECURE ?? config.SMTP_PORT === 465,
        ...(config.SMTP_USER ? { auth: { user: config.SMTP_USER, pass: config.SMTP_PASS ?? '' } } : {}),
        // Serverless functions stop when the response ends; a slow mail server must not hang them.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      })
    : null;
  return sender;
}

export function isEmailEnabled(): boolean {
  return activeSender() !== null;
}

/** Tests swap in a fake sender; null turns email off. */
export function setMailSender(next: MailSender | null, fromAddress = 'GeekOS <geekos@example.test>'): void {
  sender = next;
  from = fromAddress;
}

export async function sendMail(messages: MailMessage[]): Promise<void> {
  const active = activeSender();
  if (!active || messages.length === 0) return;
  const results = await Promise.allSettled(messages.map((message) => active.sendMail({ from, ...message })));
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      logger.error({ err: result.reason, subject: messages[index]?.subject }, 'email failed');
    }
  });
}

/** Wraps plain paragraphs in a simple, readable email layout. */
export function emailLayout(
  title: string,
  paragraphs: string[],
  action?: { label: string; url: string },
): MailMessage['html'] {
  const escape = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const body = paragraphs.map((text) => `<p style="margin:0 0 12px">${escape(text)}</p>`).join('');
  const button = action
    ? `<p style="margin:20px 0"><a href="${escape(action.url)}" style="background:#1a47d6;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:600">${escape(action.label)}</a></p>`
    : '';
  return `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1b1f2b;max-width:560px;margin:auto;padding:24px">
<h2 style="font-size:18px;margin:0 0 16px">${escape(title)}</h2>${body}${button}
<p style="color:#6b7183;font-size:12px;margin-top:24px">GeekOS · AdGeek</p></div>`;
}
