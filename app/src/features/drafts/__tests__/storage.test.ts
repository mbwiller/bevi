import AsyncStorage from '@react-native-async-storage/async-storage';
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
  await expect(saveCreationDraft('alice', creation, photo, null, draftEpoch())).rejects.toThrow('full');
});
