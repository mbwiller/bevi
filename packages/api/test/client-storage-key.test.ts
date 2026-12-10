import { describe, expect, it, vi } from 'vitest';
import { createSupabaseClientFor } from '../src/client';

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn(() => ({})) }));
vi.mock('@supabase/supabase-js', () => ({ createClient }));

describe('independent auth channel configuration', () => {
  const config = { url: 'https://project.supabase.co', publishableKey: ['sb', 'publishable', 'fixture'].join('_'),
    authStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } };
  it('preserves the existing app default when no separate namespace is requested', () => {
    createSupabaseClientFor(config);
    expect(createClient).toHaveBeenLastCalledWith(config.url, config.publishableKey, expect.objectContaining({ auth: expect.not.objectContaining({ storageKey: expect.anything() }) }));
  });
  it('passes the separate namespace to the SDK for its locks and BroadcastChannel', () => {
    createSupabaseClientFor({ ...config, authStorageKey: 'dashboard-page-fixture' });
    expect(createClient).toHaveBeenLastCalledWith(config.url, config.publishableKey, expect.objectContaining({ auth: expect.objectContaining({ storageKey: 'dashboard-page-fixture', storage: config.authStorage }) }));
  });
});
