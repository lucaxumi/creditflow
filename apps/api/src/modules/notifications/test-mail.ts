import type { AppConfig } from '../../config/environment';

// Delivery through the local Mailpit HTTP API: nothing leaves the computer.
export async function sendTestMail(
  mail: NonNullable<AppConfig['mail']>,
  to: string,
  subject: string,
  text: string,
): Promise<void> {
  const response = await fetch(mail.apiUrl + '/api/v1/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      From: { Email: 'no-reply@creditflow.test' },
      To: [{ Email: to }],
      Subject: subject,
      Text: text,
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('Test mail rejected');
}
