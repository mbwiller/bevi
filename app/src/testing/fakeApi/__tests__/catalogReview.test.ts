import type { CatalogSuggestion } from '@bevi/shared';
import { FakeApi } from '../FakeApi';
import { ME, MINOR } from '../people';
import { STORAGE_KEY, type FakeDb } from '../db';

it('canonicalizes, deduplicates, limits, persists and removes reports without publishing an alias', async () => {
  const rows = new Map<string, string>();
  const storage = {
    getItem: (key: string) => rows.get(key) ?? null,
    setItem: (key: string, value: string) => {
      rows.set(key, value);
    },
    removeItem: (key: string) => {
      rows.delete(key);
    },
  };
  const reports = () => (JSON.parse(rows.get(STORAGE_KEY)!) as FakeDb).catalogSuggestions ?? [];
  const api = new FakeApi({ storage, latency: 0 });
  api.signInAs(ME.handle);
  const drinks = (await api.bevs.getStarterCandidates()).slice(0, 21);
  const suggestion = (index: number): CatalogSuggestion => ({
    kind: 'barcode',
    barcode: '036000291452',
    bevId: drinks[index]!.id,
  });
  await api.discovery.suggest(suggestion(0));
  await api.discovery.suggest({ kind: 'barcode', barcode: '0036000291452', bevId: drinks[0]!.id });
  expect(reports()).toHaveLength(1);
  expect(reports()[0]!.input).toEqual(suggestion(0));
  expect(await api.bevs.lookupBarcode!('036000291452')).toEqual([]);
  for (let i = 1; i < 20; i++) await api.discovery.suggest(suggestion(i));
  await expect(api.discovery.suggest(suggestion(20))).rejects.toMatchObject({ code: 'rate_limited' });
  await api.discovery.suggest(suggestion(0));
  expect(reports()).toHaveLength(20);
  await api.deleteAccount();
  expect(reports()).toHaveLength(0);
});

it('rejects invalid codes, unexpected data, inactive venues and disabled review', async () => {
  const api = new FakeApi({ storage: null, latency: 0 });
  const send = (data: unknown) => api.discovery.suggest(data as CatalogSuggestion);
  await expect(send({ kind: 'closed', venueId: 'venue-1' })).rejects.toMatchObject({ code: 'unauthorized' });
  api.signInAs(MINOR.handle);
  await expect(send({ kind: 'closed', venueId: 'venue-1', lat: 42 })).rejects.toMatchObject({
    code: 'validation',
  });
  await expect(send({ kind: 'barcode', barcode: '01234567', bevId: 'diet-coke' })).rejects.toMatchObject({
    code: 'validation',
  });
  await expect(send({ kind: 'closed', venueId: 'venue-5' })).rejects.toMatchObject({ code: 'not_found' });
  await expect(send({ kind: 'wrong_link', venueId: 'venue-2' })).rejects.toMatchObject({ code: 'not_found' });
  api.setAppConfig({ catalogSuggestionsEnabled: false });
  await expect(send({ kind: 'closed', venueId: 'venue-1' })).rejects.toMatchObject({ code: 'unsupported' });
});
