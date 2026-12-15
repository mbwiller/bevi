import { createClient } from '@supabase/supabase-js';
import { recoveryRequest } from './core.ts';

Deno.serve((request) => {
  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return recoveryRequest(request, {
    intentSecret: Deno.env.get('ACCOUNT_RECOVERY_HMAC_SECRET') ?? '',
    async identity(jwt) {
      const { data, error } = await admin.auth.getUser(jwt);
      return !error && data.user?.email ? { id: data.user.id, email: data.user.email } : null;
    },
    async attempt(kind, key) {
      const { data, error } = await admin.rpc('record_account_recovery_attempt', { p_kind: kind, p_key: key });
      if (error) throw error;
      return data === true;
    },
    async verifyPassword(email, password, userId) {
      const verifier = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await verifier.auth.signInWithPassword({ email, password });
      const valid = !error && data.user?.id === userId;
      if (data.session) await verifier.auth.signOut({ scope: 'local' });
      return valid;
    },
    async rotate(userId, hash) {
      const { data, error } = await admin.rpc('rotate_recovery_code', { p_user_id: userId, p_hash: hash });
      if (error) throw error;
      return data;
    },
    async claim(username, hash, requestId, intentHash) {
      const { data, error } = await admin.rpc('claim_account_recovery', {
        p_username: username,
        p_hash: hash,
        p_request_id: requestId,
        p_intent_hash: intentHash,
      });
      if (error) throw error;
      return data;
    },
    async updatePassword(userId, password) {
      const { data, error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) throw error;
      // Revoke refresh sessions after the successful password update.
      const email = data.user?.email;
      if (!email) return;
      const revoker = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      const { error: signInError } = await revoker.auth.signInWithPassword({ email, password });
      if (!signInError) await revoker.auth.signOut({ scope: 'global' });
    },
    async finish(userId, requestId, intentHash) {
      const { data, error } = await admin.rpc('finish_account_recovery', {
        p_user_id: userId,
        p_request_id: requestId,
        p_intent_hash: intentHash,
      });
      if (error) throw error;
      return data;
    },
    async abort(userId, requestId, intentHash) {
      const { error } = await admin.rpc('abort_account_recovery', {
        p_user_id: userId,
        p_request_id: requestId,
        p_intent_hash: intentHash,
      });
      if (error) throw error;
    },
  });
});
