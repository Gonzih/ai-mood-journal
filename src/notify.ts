import nodemailer from 'nodemailer';

export async function sendTelegram(message: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_PARENT_CHAT_ID;

  if (!token || !chatId) {
    throw new Error('Telegram not configured: missing TELEGRAM_BOT_TOKEN or TELEGRAM_PARENT_CHAT_ID');
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: message,
      parse_mode: 'HTML',
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Telegram API error: ${response.status} ${body}`);
  }
}

export async function sendEmail(subject: string, htmlBody: string): Promise<void> {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT ?? '587', 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM ?? user;
  const to = process.env.SMTP_TO;

  if (!host || !user || !pass || !to) {
    throw new Error('Email not configured: missing SMTP_HOST, SMTP_USER, SMTP_PASS, or SMTP_TO');
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to,
    subject,
    html: htmlBody,
  });
}

export async function sendAlert(message: string): Promise<void> {
  const telegramConfigured =
    !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_PARENT_CHAT_ID;

  if (telegramConfigured) {
    await sendTelegram(message);
  } else {
    const subject = message.startsWith('🚨') ? 'URGENT: Mood Journal Alert' : 'Mood Journal Notification';
    const htmlBody = `<pre style="font-family: sans-serif; white-space: pre-wrap;">${message}</pre>`;
    await sendEmail(subject, htmlBody);
  }
}
