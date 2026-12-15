export interface RecoveryDeps {
  identity(jwt: string): Promise<{ id: string; email: string } | null>;
  attempt(kind: 'generate' | 'reset', key: string): Promise<boolean>;
  verifyPassword(email: string, password: string, userId: string): Promise<boolean>;
  rotate(userId: string, hash: string): Promise<string | null>;
  claim(
    username: string,
    hash: string,
    requestId: string,
    intentHash: string,
  ): Promise<{ status: string; userId?: string }>;
  updatePassword(userId: string, password: string): Promise<void>;
  finish(userId: string, requestId: string, intentHash: string): Promise<boolean>;
  abort(userId: string, requestId: string, intentHash: string): Promise<void>;
  intentSecret: string;
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Cache-Control': 'no-store',
};

function reply(status: number, body: unknown) {
  return Response.json(body, { status, headers: cors });
}

async function read(request: Request): Promise<Record<string, unknown>> {
  if (!request.body) throw new Error('body');
  const reader = request.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const item = await reader.read();
    if (item.done) break;
    size += item.value.byteLength;
    if (size > 8192) {
      await reader.cancel();
      throw new Error('body');
    }
    chunks.push(item.value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  const body = JSON.parse(new TextDecoder().decode(bytes));
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('body');
  return body;
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeRecoveryCode(code: string): string | null {
  const value = code
    .trim()
    .replace(/^BEVI-/i, '')
    .replace(/[\s-]/g, '')
    .toLowerCase();
  return /^[a-f0-9]{64}$/.test(value) ? value : null;
}

export async function recoveryHash(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}

async function hmac(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))));
}

/** Hosted ingress supplies CF-Connecting-IP; local gateways append XFF. */
function clientIp(request: Request): string | null {
  const ip = (request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',').at(-1))
    ?.trim()
    .toLowerCase();
  if (!ip || ip.length > 45) return null;
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(ip) && ip.split('.').every((part) => Number(part) <= 255))
    return ip.split('.').map(Number).join('.');
  // Normalize equivalent IPv6 spellings so they cannot multiply buckets.
  if (/^[a-f0-9:]+$/.test(ip) && ip.includes(':')) {
    try {
      return new URL(`http://[${ip}]`).hostname;
    } catch {
      /* invalid address */
    }
  }
  return null;
}

export async function recoveryRequest(request: Request, deps: RecoveryDeps): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return reply(405, { code: 'validation', message: 'Use POST' });
  if (!deps.intentSecret) return reply(503, { code: 'network', message: 'Recovery is temporarily unavailable' });
  let body: Record<string, unknown>;
  try {
    body = await read(request);
  } catch {
    return reply(400, { code: 'validation', message: 'Invalid recovery request' });
  }

  try {
    if (body.action === 'generate') {
      if (typeof body.currentPassword !== 'string' || !body.currentPassword || body.currentPassword.length > 128) {
        return reply(400, { code: 'validation', message: 'Enter your current password' });
      }
      const who = await deps.identity(request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '');
      if (!who) return reply(401, { code: 'unauthorized', message: 'Could not verify your current password' });
      // Charge wrong passwords too, before spending GoTrue's shared sign-in allowance.
      if (!(await deps.attempt('generate', who.id))) {
        return reply(429, { code: 'rate_limited', message: 'Too many recovery codes. Try again later' });
      }
      if (!(await deps.verifyPassword(who.email, body.currentPassword, who.id))) {
        return reply(401, { code: 'unauthorized', message: 'Could not verify your current password' });
      }
      const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
      const expiresAt = await deps.rotate(who.id, await recoveryHash(raw));
      if (!expiresAt) return reply(429, { code: 'rate_limited', message: 'Too many recovery codes. Try again later' });
      return reply(200, { code: `BEVI-${raw.match(/.{8}/g)!.join('-')}`, expiresAt });
    }

    if (body.action !== 'reset') return reply(400, { code: 'validation', message: 'Invalid recovery request' });
    const ip = clientIp(request);
    if (!ip) return reply(503, { code: 'network', message: 'Recovery is temporarily unavailable' });
    // No handle/global bucket: an attacker cannot spend another person's allowance.
    if (!(await deps.attempt('reset', await hmac(deps.intentSecret, `ip\0${ip}`)))) {
      return reply(429, { code: 'rate_limited', message: 'Too many attempts. Try again later' });
    }
    if (
      typeof body.username !== 'string' ||
      typeof body.code !== 'string' ||
      typeof body.newPassword !== 'string' ||
      typeof body.requestId !== 'string'
    ) {
      return reply(400, { code: 'validation', message: 'Enter your username, recovery code and new password' });
    }
    if (body.newPassword.length < 8 || body.newPassword.length > 128) {
      return reply(400, { code: 'validation', message: 'Use a password between 8 and 128 characters' });
    }
    const hash = await recoveryHash(normalizeRecoveryCode(body.code) ?? 'invalid');
    const intent = await hmac(deps.intentSecret, `intent\0${body.requestId}\0${body.newPassword}`);
    const claim = await deps.claim(body.username.trim().toLowerCase(), hash, body.requestId, intent);
    if (claim.status === 'rate_limited')
      return reply(429, { code: 'rate_limited', message: 'Too many attempts. Try again later' });
    if (!claim.userId || !['pending', 'complete'].includes(claim.status)) {
      return reply(401, {
        code: 'unauthorized',
        message: 'The username or recovery code is invalid, expired, or already used',
      });
    }
    if (claim.status === 'complete') return reply(200, { recovered: true });
    try {
      await deps.updatePassword(claim.userId, body.newPassword);
    } catch (error) {
      // If abort itself fails, SQL reopens the unfinished claim after its lease expires.
      await deps.abort(claim.userId, body.requestId, intent);
      if ((error as { code?: string })?.code === 'weak_password') {
        return reply(400, {
          code: 'validation',
          message: 'Choose a stronger password. Your recovery code is still available',
        });
      }
      throw error;
    }
    // After Auth succeeds, preserve the exact-intent receipt if finishing is interrupted.
    if (!(await deps.finish(claim.userId, body.requestId, intent))) throw new Error('finish');
    return reply(200, { recovered: true });
  } catch {
    return reply(503, {
      code: 'network',
      message:
        'Recovery was not confirmed. Retry the same request within five minutes, or try signing in with your new password',
    });
  }
}
