import { recoveryHash, recoveryRequest, type RecoveryDeps } from './core.ts';
import { revokeResetSessions } from './sessions.ts';

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
const reset = {
  action: 'reset',
  username: 'owner',
  code: 'a'.repeat(64),
  newPassword: 'example-new-password',
  requestId: 'example-request',
};
function request(body: unknown, ip = '192.0.2.1') {
  return new Request('https://example.test', {
    method: 'POST',
    headers: { Authorization: 'Bearer fixture', 'x-forwarded-for': ip },
    body: JSON.stringify(body),
  });
}
function fixture() {
  let verifications = 0,
    claims = 0,
    aborts = 0,
    updates = 0,
    finishes = 0;
  let hour = 0;
  const counts = new Map<string, number>();
  const keys: string[] = [];
  const deps: RecoveryDeps = {
    intentSecret: 'synthetic-test-hmac-key',
    identity: async () => ({ id: 'user-a', email: 'fixture@example.test' }),
    attempt: async (kind, key) => {
      keys.push(key);
      const bucket = `${hour}:${kind}:${key}`;
      const count = (counts.get(bucket) ?? 0) + 1;
      counts.set(bucket, count);
      return count <= (kind === 'generate' ? 5 : 50);
    },
    verifyPassword: async () => {
      verifications++;
      return false;
    },
    rotate: async () => '2027-12-15T00:00:00Z',
    claim: async () => {
      claims++;
      return { status: 'pending', userId: 'user-a' };
    },
    updatePassword: async () => {
      updates++;
    },
    abort: async () => {
      aborts++;
    },
    finish: async () => {
      finishes++;
      return true;
    },
  };
  return {
    deps,
    keys,
    nextHour() {
      hour++;
    },
    counts: () => ({ verifications, claims, aborts, updates, finishes }),
  };
}

Deno.test('generate: sixth wrong password never calls GoTrue', async () => {
  const f = fixture();
  const body = { action: 'generate', currentPassword: 'wrong-password' };
  for (let n = 0; n < 5; n++) equal((await recoveryRequest(request(body), f.deps)).status, 401);
  const blocked = await recoveryRequest(request(body), f.deps);
  equal(blocked.status, 429);
  equal(await blocked.json(), { code: 'rate_limited', message: 'Too many recovery codes. Try again later' });
  equal(f.counts().verifications, 5);
});

Deno.test('admission fails closed before password verification or a reset claim', async () => {
  const f = fixture();
  f.deps.attempt = async () => {
    throw new Error('database unavailable');
  };
  equal((await recoveryRequest(request({ action: 'generate', currentPassword: 'password' }), f.deps)).status, 503);
  equal((await recoveryRequest(request(reset), f.deps)).status, 503);
  equal(f.counts().verifications, 0);
  equal(f.counts().claims, 0);
});

Deno.test('transient password failure releases code for a fresh request', async () => {
  const f = fixture();
  let reserved = false;
  f.deps.claim = async () => {
    if (reserved) return { status: 'invalid' };
    reserved = true;
    return { status: 'pending', userId: 'user-a' };
  };
  f.deps.abort = async () => {
    reserved = false;
  };
  f.deps.updatePassword = async () => {
    throw new Error('temporary Auth failure');
  };
  equal((await recoveryRequest(request(reset), f.deps)).status, 503);
  equal(reserved, false);
  equal(f.counts().finishes, 0);
  f.deps.updatePassword = async () => {};
  equal((await recoveryRequest(request({ ...reset, requestId: 'new-request' }), f.deps)).status, 200);
  equal(f.counts().finishes, 1);
});

Deno.test('abort failure fails closed; password success followed by finish failure keeps retry receipt', async () => {
  const f = fixture();
  f.deps.updatePassword = async () => {
    throw new Error('Auth unavailable');
  };
  f.deps.abort = async () => {
    throw new Error('database unavailable');
  };
  equal((await recoveryRequest(request(reset), f.deps)).status, 503);
  equal(f.counts().finishes, 0);
  const g = fixture();
  g.deps.finish = async () => {
    throw new Error('database unavailable');
  };
  equal((await recoveryRequest(request(reset), g.deps)).status, 503);
  equal(g.counts().aborts, 0);
});

Deno.test('IP flood cannot block another IP or a valid owner after the window', async () => {
  const f = fixture();
  f.deps.claim = async (_username, hash) => ({
    status: hash === (await recoveryHash('a'.repeat(64))) ? 'pending' : 'invalid',
    userId: 'user-a',
  });
  for (let i = 0; i < 50; i++)
    equal((await recoveryRequest(request({ ...reset, code: 'b'.repeat(64) }), f.deps)).status, 401);
  equal((await recoveryRequest(request(reset), f.deps)).status, 429);
  equal((await recoveryRequest(request({ ...reset, username: 'other' }, '192.0.2.2'), f.deps)).status, 200);
  equal((await recoveryRequest(request(reset, '192.0.2.3'), f.deps)).status, 200);
  f.nextHour();
  equal((await recoveryRequest(request(reset), f.deps)).status, 200);
  equal(
    f.keys.every((key) => /^[a-f0-9]{64}$/.test(key)),
    true,
  );
});

Deno.test('forwarded spoof prefixes do not change the bucket; missing IP fails closed', async () => {
  const f = fixture();
  await recoveryRequest(request(reset, '192.0.2.1'), f.deps);
  await recoveryRequest(request(reset, '198.51.100.1, 192.0.2.1'), f.deps);
  equal(f.keys[0], f.keys[1]);
  equal((await recoveryRequest(request(reset, ''), f.deps)).status, 503);
  equal((await recoveryRequest(request(reset, 'not-an-ip'), f.deps)).status, 503);
});

Deno.test('missing dedicated HMAC configuration disables both operations', async () => {
  const f = fixture();
  f.deps.intentSecret = '';
  equal((await recoveryRequest(request(reset), f.deps)).status, 503);
  equal((await recoveryRequest(request({ action: 'generate', currentPassword: 'password' }), f.deps)).status, 503);
  equal(f.keys.length, 0);
  equal(f.counts().verifications, 0);
});

Deno.test('hosted client-IP header takes precedence over caller forwarding headers', async () => {
  const f = fixture();
  const first = request(reset, '198.51.100.1');
  first.headers.set('cf-connecting-ip', '192.0.2.1');
  const second = request(reset, '198.51.100.2');
  second.headers.set('cf-connecting-ip', '192.0.2.1');
  await recoveryRequest(first, f.deps);
  await recoveryRequest(second, f.deps);
  equal(f.keys[0], f.keys[1]);
});

Deno.test('two trusted network addresses produce two distinct reset buckets', async () => {
  const f = fixture();
  for (const ip of ['192.0.2.1', '192.0.2.2']) {
    const req = request({ action: 'reset' }, '198.51.100.1');
    req.headers.set('cf-connecting-ip', ip);
    equal((await recoveryRequest(req, f.deps)).status, 400);
  }
  equal(new Set(f.keys).size, 2);
  equal(f.counts().claims, 0);
});

for (const failure of ['none', 'missing_email', 'sign_in', 'no_session', 'global_sign_out', 'thrown']) {
  Deno.test(`session revocation: ${failure} preserves a successful password change and logs no personal data`, async () => {
    const f = fixture();
    const warnings: string[] = [];
    const scopes: string[] = [];
    const auth = {
      signInWithPassword: async () => ({
        data: { session: failure === 'no_session' ? null : {} },
        error: failure === 'sign_in' ? new Error('private Auth details') : null,
      }),
      signOut: async ({ scope }: { scope: 'global' }) => {
        scopes.push(scope);
        if (failure === 'thrown') throw new Error('private Auth details');
        return { error: failure === 'global_sign_out' ? new Error('private Auth details') : null };
      },
    };
    f.deps.updatePassword = (_id, password) => revokeResetSessions(
      failure === 'missing_email' ? undefined : 'fixture@example.test', password, () => auth, (line) => warnings.push(line),
    );
    equal((await recoveryRequest(request(reset), f.deps)).status, 200);
    equal(f.counts().finishes, 1);
    equal(f.counts().aborts, 0);
    equal(scopes, ['none', 'global_sign_out', 'thrown'].includes(failure) ? ['global'] : []);
    const stage = failure === 'no_session' ? 'sign_in' : failure === 'thrown' ? 'global_sign_out' : failure;
    equal(warnings.map((line) => JSON.parse(line)), failure === 'none' ? [] : [
      { event: 'recovery_session_revocation_failed', stage },
    ]);
  });
}
