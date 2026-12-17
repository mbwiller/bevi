import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { isDrinkOrder, type Bucket, type DrinkOrder, type NutritionPreview, type Venue } from '@bevi/shared';
import type { DetailsForm } from '@/features/create-bev/DetailsStep';
import type { PreparedPhoto } from '@/features/create-bev/photoCommon';

export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const DRAFT_IMAGE_MAX_BYTES = 1024 * 1024;
const PREFIX = 'bevi.work-draft.v1.';
const MAX_RANKING_DRAFTS = 20;
let epoch = 0;
let activeOwner: string | undefined;
let queue: Promise<unknown> = Promise.resolve();
const writtenPhotos = new Map<string, PreparedPhoto>();

export interface CreationDraft {
  form: DetailsForm;
  step: 0 | 1 | 2;
  barcode?: string;
  nutrition: NutritionPreview | null;
  scanned: NutritionPreview | null;
  createdBevId?: string;
}
export interface RankingDraft { note: string; bucket: Bucket | null; venue?: Venue | null; order?: DrinkOrder; photo?: PreparedPhoto | null; missingPhoto?: boolean }
interface Envelope<T> { savedAt: number; value: T }
export function draftEpoch() { return epoch; }
function key(owner: string, kind: string) { return `${PREFIX}${encodeURIComponent(owner)}.${kind}`; }
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const work = queue.then(fn, fn);
  queue = work.catch(() => undefined);
  return work;
}

// No platform globals or Node Buffer: Hermes, browser and tests use the same byte representation.
const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function encode(bytes: Uint8Array): string {
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 3) {
    const a = bytes[offset]!, b = bytes[offset + 1], c = bytes[offset + 2];
    chunks.push(BASE64[a >> 2]! + BASE64[((a & 3) << 4) | ((b ?? 0) >> 4)]!
      + (b === undefined ? '=' : BASE64[((b & 15) << 2) | ((c ?? 0) >> 6)]!) + (c === undefined ? '=' : BASE64[c & 63]!));
  }
  return chunks.join('');
}
function decode(value: string): Uint8Array {
  if (!value || value.length > Math.ceil(DRAFT_IMAGE_MAX_BYTES / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new Error('invalid_draft_photo');
  const bytes = new Uint8Array(value.length / 4 * 3 - (value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0));
  let at = 0;
  for (let i = 0; i < value.length; i += 4) {
    const n = (BASE64.indexOf(value[i]!) << 18) | (BASE64.indexOf(value[i + 1]!) << 12)
      | (Math.max(0, BASE64.indexOf(value[i + 2]!)) << 6) | Math.max(0, BASE64.indexOf(value[i + 3]!));
    if (at < bytes.length) bytes[at++] = n >> 16;
    if (at < bytes.length) bytes[at++] = (n >> 8) & 255;
    if (at < bytes.length) bytes[at++] = n & 255;
  }
  return bytes;
}

async function savePhoto(photoKey: string, photo: PreparedPhoto | null): Promise<boolean> {
  if (!photo) {
    writtenPhotos.delete(photoKey);
    await AsyncStorage.removeItem(photoKey);
    return true;
  }
  if (writtenPhotos.get(photoKey) === photo) return true;
  const file = photo.file;
  const length = file instanceof ArrayBuffer || ArrayBuffer.isView(file) ? file.byteLength : file.size;
  // Web AsyncStorage is localStorage (~5 MB, shared with the auth session): never keep photo bytes there.
  if (Platform.OS === 'web' || !length || length > DRAFT_IMAGE_MAX_BYTES) {
    writtenPhotos.delete(photoKey);
    await AsyncStorage.removeItem(photoKey);
    return false;
  }
  const bytes = file instanceof ArrayBuffer ? new Uint8Array(file) : ArrayBuffer.isView(file)
    ? new Uint8Array(file.buffer, file.byteOffset, file.byteLength) : new Uint8Array(await file.arrayBuffer());
  try {
    await AsyncStorage.setItem(photoKey, JSON.stringify({ data: encode(bytes), width: photo.width, height: photo.height }));
  } catch {
    // Storage full: keep the draft's fields and report the photo as not saved.
    writtenPhotos.delete(photoKey);
    await AsyncStorage.removeItem(photoKey).catch(() => undefined);
    return false;
  }
  writtenPhotos.set(photoKey, photo);
  return true;
}
async function readPhoto(photoKey: string): Promise<PreparedPhoto | null> {
  const raw = await AsyncStorage.getItem(photoKey);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (typeof value.data !== 'string' || !(value.width > 0) || !(value.height > 0)) return null;
    return { uri: `data:image/jpeg;base64,${value.data}`, file: decode(value.data), mimeType: 'image/jpeg', width: value.width, height: value.height };
  } catch { return null; }
}
async function read<T>(draftKey: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(draftKey);
  if (!raw) return null;
  try {
    const envelope = JSON.parse(raw) as Envelope<T>;
    if (!Number.isFinite(envelope.savedAt) || envelope.savedAt > Date.now() || Date.now() - envelope.savedAt > DRAFT_TTL_MS || !envelope.value) {
      await drop(draftKey);
      return null;
    }
    return envelope.value;
  } catch { await drop(draftKey); return null; }
}
async function drop(draftKey: string) {
  const keys = [draftKey, `${draftKey}.photo`, `${draftKey}.label`];
  keys.forEach((k) => writtenPhotos.delete(k));
  await AsyncStorage.multiRemove(keys);
}
export function loadCreationDraft(owner: string) {
  return serial(async () => {
    const draftKey = key(owner, 'create');
    const value = await read<CreationDraft & { hadPhoto: boolean; hadLabel: boolean }>(draftKey);
    if (!value) return null;
    if (!value.form || typeof value.form.name !== 'string' || typeof value.form.brand !== 'string' || typeof value.form.flavor !== 'string' || ![0, 1, 2].includes(value.step)) {
      await drop(draftKey);
      return null;
    }
    const photo = await readPhoto(`${draftKey}.photo`), label = await readPhoto(`${draftKey}.label`);
    return { ...value, photo, label, missingPhotos: !!(value.hadPhoto && !photo || value.hadLabel && !label) };
  });
}
export function saveCreationDraft(owner: string, value: CreationDraft, photo: PreparedPhoto | null, label: PreparedPhoto | null, generation: number) {
  return serial(async () => {
    if (generation !== epoch) return false;
    const draftKey = key(owner, 'create');
    const photoSaved = await savePhoto(`${draftKey}.photo`, photo);
    const labelSaved = await savePhoto(`${draftKey}.label`, label);
    await AsyncStorage.setItem(draftKey, JSON.stringify({ savedAt: Date.now(), value: { ...value, hadPhoto: !!photo, hadLabel: !!label } }));
    return photoSaved && labelSaved;
  });
}
export function removeCreationDraft(owner: string) { return serial(() => drop(key(owner, 'create'))); }
export function loadRankingDraft(owner: string, bevId: string) {
  return serial(async () => {
    const draftKey = key(owner, `rank.${encodeURIComponent(bevId)}`);
    const value = await read<Omit<RankingDraft, 'photo' | 'missingPhoto'> & { hadPhoto?: boolean }>(draftKey);
    if (!value || typeof value.note !== 'string' || value.note.length > 140 || ![null, 'LOVED', 'FINE', 'DISLIKED'].includes(value.bucket)) return null;
    const { hadPhoto, ...fields } = value;
    if (!isDrinkOrder(fields.order)) delete fields.order;
    if (hadPhoto === undefined) return fields; // Older caption-only drafts.
    const photo = await readPhoto(`${draftKey}.photo`);
    return { ...fields, photo, missingPhoto: !!hadPhoto && !photo };
  });
}
export function saveRankingDraft(owner: string, bevId: string, value: RankingDraft, generation: number, photo?: PreparedPhoto | null) {
  return serial(async () => {
    if (generation !== epoch) return false;
    const draftKey = key(owner, `rank.${encodeURIComponent(bevId)}`);
    const photoSaved = await savePhoto(`${draftKey}.photo`, photo ?? null);
    const fields = { note: value.note, bucket: value.bucket,
      ...(isDrinkOrder(value.order) && Object.keys(value.order).length ? { order: value.order } : {}), ...(value.venue === undefined ? {} : { venue: value.venue }),
      ...(photo === undefined ? {} : { hadPhoto: !!photo }) };
    await AsyncStorage.setItem(draftKey, JSON.stringify({ savedAt: Date.now(), value: fields }));
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(key(owner, 'rank.')) && !k.endsWith('.photo') && !k.endsWith('.label'));
    if (keys.length > MAX_RANKING_DRAFTS) {
      const rows = [...await AsyncStorage.multiGet(keys)];
      rows.sort((a, b) => { try { return JSON.parse(a[1]!).savedAt - JSON.parse(b[1]!).savedAt; } catch { return 0; } });
      for (const [draftKey] of rows.slice(0, keys.length - MAX_RANKING_DRAFTS)) await drop(draftKey);
    }
    return photoSaved;
  });
}
export function removeRankingDraft(owner: string, bevId: string) { return serial(() => drop(key(owner, `rank.${encodeURIComponent(bevId)}`))); }

/** Invalidate in-flight screen writes synchronously before scheduling deletion. */
export function clearWorkDrafts(keepOwner?: string) {
  if (!keepOwner || keepOwner !== activeOwner) epoch++;
  activeOwner = keepOwner;
  writtenPhotos.clear();
  return serial(async () => {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX) && (!keepOwner || !k.startsWith(key(keepOwner, ''))));
    await AsyncStorage.multiRemove(keys);
    if (keepOwner) {
      const owned = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(key(keepOwner, '')));
      for (const draftKey of owned.filter((k) => !k.endsWith('.photo') && !k.endsWith('.label'))) await read(draftKey);
      if (!await AsyncStorage.getItem(key(keepOwner, 'create'))) await drop(key(keepOwner, 'create'));
    }
  });
}
