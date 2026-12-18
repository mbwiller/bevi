import { createHandler, type Source, Unavailable } from './core.ts';

// Every read, including cache validation, runs with the original caller's
// token. The service-role key is deliberately unavailable to this module.
function source(authorization: string): Source {
  const origin = Deno.env.get('SUPABASE_URL');
  const apikey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!origin || !apikey) throw new Unavailable(503);
  async function read(name: string, viewerId: string, ids?: string[]) {
    const response = await fetch(origin + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: apikey!, authorization, 'content-type': 'application/json' },
      body: JSON.stringify({ p_expected_user_id: viewerId, p_ids: ids }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new Unavailable(response.status);
      const error = await response.json().catch(() => null);
      if (error?.message === 'BEVI_RATE_LIMITED' || response.status === 429) throw new Unavailable(429);
      if (error?.code === 'PGRST202') throw new Unavailable(410);
      throw new Unavailable(503);
    }
    return response.json();
  }
  return {
    stamp: (uid, ids) => read('get_prediction_stamp', uid, ids),
    snapshot: (uid) => read('get_served_prediction_input', uid),
  };
}
Deno.serve(createHandler(source));
