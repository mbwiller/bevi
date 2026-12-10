import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { clearWorkDrafts, draftEpoch, DRAFT_IMAGE_MAX_BYTES, DRAFT_TTL_MS, loadCreationDraft, loadRankingDraft,
  removeCreationDraft, removeRankingDraft, saveCreationDraft, saveRankingDraft } from '../storage';
import type { PreparedPhoto } from '@/features/create-bev/photoCommon';

const creation = { form: { name: 'Interrupted soda', brand: 'Test brand', flavor: '', categoryId: 'soda' as const,
  priceTier: null, priceEstimated: true }, step: 1 as const, nutrition: null, scanned: null, barcode: '12345678' };
const photo: PreparedPhoto = { uri: 'blob:will-expire', file: new Uint8Array([255, 216, 255, 217, 1]), mimeType: 'image/jpeg', width: 600, height: 800 };
beforeEach(async () => { await clearWorkDrafts(); });
afterEach(() => jest.restoreAllMocks());

it('restores fields and JPEG bytes independently of a terminated preview and never persists remote upload IDs', async () => {
  await saveCreationDraft('alice', creation, photo, null, draftEpoch());
  const recovered = await loadCreationDraft('alice');
  expect(recovered).toMatchObject({ ...creation, missingPhotos: false });
  expect(recovered!.photo!.uri).toMatch(/^data:image\/jpeg;base64,/);
  expect(recovered!.photo!.file).toEqual(photo.file);
  expect(await loadCreationDraft('bob')).toBeNull();
});
it('drops unavailable or oversized images while retaining fields and warning on resume', async () => {
  expect(await saveCreationDraft('alice', creation, { ...photo, file: new Uint8Array(DRAFT_IMAGE_MAX_BYTES + 1) }, null, draftEpoch())).toBe(false);
  expect(await loadCreationDraft('alice')).toMatchObject({ form: creation.form, photo: null, missingPhotos: true });
});
it('expires all creation data after seven days', async () => {
  await saveCreationDraft('alice', creation, photo, photo, draftEpoch());
  jest.spyOn(Date, 'now').mockReturnValue(Date.now() + DRAFT_TTL_MS + 1);
  expect(await loadCreationDraft('alice')).toBeNull();
  expect((await AsyncStorage.getAllKeys()).filter(k => k.startsWith('bevi.work-draft.'))).toEqual([]);
});
it('preserves only ranking input and clears drafts deliberately or after successful submission', async () => {
  await saveRankingDraft('alice', 'bev', { note: 'Keep this note', bucket: 'LOVED', venue: null }, draftEpoch());
  expect(await loadRankingDraft('alice', 'bev')).toEqual({ note: 'Keep this note', bucket: 'LOVED', venue: null });
  await removeRankingDraft('alice', 'bev');
  await saveCreationDraft('alice', creation, photo, null, draftEpoch());
  await removeCreationDraft('alice');
  expect(await loadRankingDraft('alice', 'bev')).toBeNull();
  expect(await loadCreationDraft('alice')).toBeNull();
});
it('rejects old in-flight writes after account switching or sign-out and keeps unrelated storage', async () => {
  const old = draftEpoch();
  await AsyncStorage.setItem('unrelated', 'keep');
  await saveCreationDraft('alice', creation, photo, null, old);
  await clearWorkDrafts('bob');
  await saveCreationDraft('alice', creation, photo, null, old);
  expect(await loadCreationDraft('alice')).toBeNull();
  await saveRankingDraft('bob', 'bev', { note: 'Bob', bucket: null }, draftEpoch());
  await clearWorkDrafts();
  expect(await loadRankingDraft('bob', 'bev')).toBeNull();
  expect(await AsyncStorage.getItem('unrelated')).toBe('keep');
});
it('surfaces write failures instead of claiming a draft was saved', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
  await expect(saveCreationDraft('alice', creation, null, null, draftEpoch())).rejects.toThrow('full');
});

it('restores a ranking photo from bytes and never saves a preview URL or asset ID', async () => {
  await saveRankingDraft('alice', 'bev', { note: 'At the cafe', bucket: 'LOVED' }, draftEpoch(), photo);
  expect(await loadRankingDraft('alice', 'bev')).toMatchObject({ note: 'At the cafe', photo: { file: photo.file }, missingPhoto: false });
  const rows = await AsyncStorage.multiGet((await AsyncStorage.getAllKeys()).filter(k => k.startsWith('bevi.work-draft.')));
  expect(JSON.stringify(rows)).not.toContain('blob:will-expire');
  expect(JSON.stringify(rows)).not.toContain('assetId');
  expect(await loadRankingDraft('bob', 'bev')).toBeNull();
  await removeRankingDraft('alice', 'bev');
  expect((await AsyncStorage.getAllKeys()).filter(k => k.startsWith('bevi.work-draft.'))).toEqual([]);
});

it('keeps the caption and warns when a ranking photo is oversized or missing', async () => {
  const fields = { note: 'Keep me', bucket: 'FINE' as const };
  expect(await saveRankingDraft('alice', 'bev', fields, draftEpoch(), { ...photo, file: new Uint8Array(DRAFT_IMAGE_MAX_BYTES + 1) })).toBe(false);
  expect(await loadRankingDraft('alice', 'bev')).toMatchObject({ ...fields, photo: null, missingPhoto: true });
  await saveRankingDraft('alice', 'bev', fields, draftEpoch(), photo);
  const photoKey = (await AsyncStorage.getAllKeys()).find(k => k.endsWith('.rank.bev.photo'))!;
  await AsyncStorage.removeItem(photoKey);
  expect(await loadRankingDraft('alice', 'bev')).toMatchObject({ ...fields, photo: null, missingPhoto: true });
});

it('removes ranking photo bytes when the draft expires or the photo is removed', async () => {
  const fields = { note: 'Caption', bucket: null };
  await saveRankingDraft('alice', 'bev', fields, draftEpoch(), photo);
  await saveRankingDraft('alice', 'bev', fields, draftEpoch(), null);
  expect(await loadRankingDraft('alice', 'bev')).toMatchObject({ photo: null, missingPhoto: false });
  expect((await AsyncStorage.getAllKeys()).filter(k => k.endsWith('.photo'))).toEqual([]);
  await saveRankingDraft('alice', 'bev', fields, draftEpoch(), photo);
  jest.spyOn(Date, 'now').mockReturnValue(Date.now() + DRAFT_TTL_MS + 1);
  expect(await loadRankingDraft('alice', 'bev')).toBeNull();
  expect((await AsyncStorage.getAllKeys()).filter(k => k.startsWith('bevi.work-draft.'))).toEqual([]);
});

it('counts drafts independently of photo sidecars and evicts old drafts with their bytes', async () => {
  const now = Date.now();
  const clock = jest.spyOn(Date, 'now');
  for (let i = 0; i < 21; i++) {
    clock.mockReturnValue(now + i);
    await saveRankingDraft('alice', `bev-${i}`, { note: `Caption ${i}`, bucket: null }, draftEpoch(), photo);
  }
  expect(await loadRankingDraft('alice', 'bev-0')).toBeNull();
  expect(await loadRankingDraft('alice', 'bev-1')).toMatchObject({ photo: { file: photo.file } });
  const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith('bevi.work-draft.'));
  expect(keys).toHaveLength(40);
  expect(keys.some(k => k.endsWith('.rank.bev-0.photo'))).toBe(false);
});

it('does not save ranking media after account switching invalidates its draft generation', async () => {
  const old = draftEpoch();
  await clearWorkDrafts('bob');
  expect(await saveRankingDraft('alice', 'bev', { note: 'Old account', bucket: null }, old, photo)).toBe(false);
  expect(await loadRankingDraft('alice', 'bev')).toBeNull();
});
it('never writes photo bytes on web, where storage is the small localStorage shared with the session', async () => {
  const realOS = Platform.OS;
  Platform.OS = 'web';
  try {
    expect(await saveCreationDraft('alice', creation, photo, photo, draftEpoch())).toBe(false);
    expect(await saveRankingDraft('alice', 'bev', { note: 'n', bucket: 'LOVED' }, draftEpoch(), photo)).toBe(false);
    expect((await AsyncStorage.getAllKeys()).filter(k => k.endsWith('.photo') || k.endsWith('.label'))).toEqual([]);
    expect(await loadCreationDraft('alice')).toMatchObject({ form: creation.form, photo: null, missingPhotos: true });
    expect(await loadRankingDraft('alice', 'bev')).toMatchObject({ note: 'n', photo: null, missingPhoto: true });
  } finally { Platform.OS = realOS; }
});
it('keeps the draft fields when the photo does not fit in storage', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('QuotaExceededError'));
  expect(await saveCreationDraft('alice', creation, photo, null, draftEpoch())).toBe(false);
  expect(await loadCreationDraft('alice')).toMatchObject({ form: creation.form, photo: null, missingPhotos: true });
});
