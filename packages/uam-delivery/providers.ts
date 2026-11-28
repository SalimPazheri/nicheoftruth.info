export interface SmsVerificationProvider {
  startVerification(destination: string): Promise<string>;
  checkVerification(reference: string, destination: string, code: string): Promise<boolean>;
}

export interface EmailDeliveryProvider {
  sendInvitation(input: { to: string; origin: string; token: string; id: string }): Promise<void>;
}

export function twilioVerify(service: string, key: string, secret: string): SmsVerificationProvider {
  if (!/^VA[\da-f]{32}$/i.test(service)) throw new Error('Invalid SMS service');
  const authorization = `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`;
  async function send(path: string, values: Record<string, string>) {
    return fetch(`https://verify.twilio.com/v2/Services/${service}/${path}`, {
      method: 'POST', headers: { Authorization: authorization }, body: new URLSearchParams(values),
      signal: AbortSignal.timeout(6500), redirect: 'error',
    });
  }
  return {
    async startVerification(destination) {
      const result = await send('Verifications', { To: destination, Channel: 'sms' });
      if (!result.ok) throw new Error('SMS delivery failed');
      const value = await result.json();
      if (value.status !== 'pending' || value.to !== destination || !/^VE[\da-f]{32}$/i.test(value.sid)) throw new Error('Invalid SMS result');
      return value.sid as string;
    },
    async checkVerification(reference, destination, code) {
      const result = await send('VerificationCheck', { VerificationSid: reference, Code: code });
      if (result.status === 404) return false;
      if (!result.ok) throw new Error('SMS check failed');
      const value = await result.json();
      return value.status === 'approved' && value.sid === reference && value.to === destination;
    },
  };
}

export function resendEmail(key: string, sender: string): EmailDeliveryProvider {
  return {
    async sendInvitation({ to, origin, token, id }) {
      const link = new URL('/', origin);
      link.hash = `invite=${token}`;
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `access-invitation/${id}` },
        body: JSON.stringify({ from: sender, to: [to], subject: 'Invitation to request application access',
          text: `You have been invited to request access. Open ${link.href} and complete verification. The invitation expires after 24 hours.` }),
        redirect: 'error', signal: AbortSignal.timeout(6500),
      });
      if (!result.ok) throw new Error('Invitation delivery failed');
    },
  };
}
