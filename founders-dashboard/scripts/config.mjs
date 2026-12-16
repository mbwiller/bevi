/** Only this allowlist reaches the browser; errors never echo environment values. */
export function publicConfig(env) {
  const rawUrl = (env.PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
  let url;
  try { url = new URL(rawUrl); } catch { throw new Error('PUBLIC_SUPABASE_URL must be a valid project URL.'); }
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('PUBLIC_SUPABASE_URL must use HTTPS (HTTP is allowed only on localhost), with no credentials, path or query.');
  }
  let anon = false;
  try {
    const parts = key.split('.');
    anon = parts.length === 3 && parts.every(p => /^[\w-]+$/.test(p)) && JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).role === 'anon';
  } catch { /* Not an anon key. */ }
  if ((!/^sb_publishable_[\w-]+$/.test(key) && !anon) || key === 'sb_publishable_replace_me') {
    throw new Error('PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a publishable or legacy anon key. Privileged credentials must never be bundled.');
  }
  return { url: url.origin, publishableKey: key };
}

export function contentPolicy(origin) {
  return `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'${origin ? ` ${origin}` : ''}; base-uri 'none'; form-action 'none'; object-src 'none'`;
}
