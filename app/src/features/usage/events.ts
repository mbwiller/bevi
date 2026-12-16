import { USAGE_ACTIONS, USAGE_EVENT_NAMES, type UsageEvent, type UsageEventName, type UsageProperties } from '@bevi/shared';

export type UsageCapture = (name: UsageEventName, properties?: UsageProperties, flowId?: string) => void;
const ignore: UsageCapture = () => {};
let begin: (activity?: boolean) => UsageCapture = () => ignore;
/** Independent of the internal bug reporter's single API listener. */
export function setUsageCapture(factory: ((activity?: boolean) => UsageCapture) | null) { begin = factory ?? (() => ignore); }
export function beginUsage(activity = true): UsageCapture { try { return begin(activity); } catch { return ignore; } }
export function captureUsage(name: UsageEventName, properties: UsageProperties = {}, flowId?: string) {
  try { begin(name !== 'recommendation_context' && name !== 'delivery_health')(name, properties, flowId); } catch { /* Measurement never blocks an interaction. */ }
}
export const USAGE_UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
export function usageId(): string {
  const crypto = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (b: Uint8Array) => Uint8Array } }).crypto;
  if (crypto?.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6]! & 15) | 64; bytes[8] = (bytes[8]! & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
const codes = ['unauthorized','not_found','conflict','validation','rate_limited','age_restricted','network','unknown'];
export function usageErrorCode(error: unknown): NonNullable<UsageProperties['errorCode']> {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && codes.includes(code) ? code as NonNullable<UsageProperties['errorCode']> : 'unknown';
}
const properties: Record<UsageEventName, readonly string[]> = {
  foreground: [], action: ['action','ok','durationMs','errorCode','bevId','categoryId'], onboarding: ['step'],
  search: ['source','resultCount','peopleCount'], search_open: ['source','bevId','categoryId'], barcode: ['ok','resultCount','durationMs','errorCode'],
  comparison_start: ['bevId'], comparison_complete: ['bevId','resultCount'], draft_save: ['kind'], draft_resume: ['kind'], draft_complete: ['kind'],
  recommendation_context: ['requestId'], delivery_health: ['dropped','attempts'],
};
/** The disk queue is untrusted too. Reject extras BEFORE persistence or network. */
export function safeUsageEvent(value: unknown): UsageEvent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const e = value as UsageEvent;
  if (Object.keys(e).some(k => !['schemaVersion','id','sessionId','flowId','occurredAt','platform','appVersion','build','name','properties'].includes(k))
    || e.schemaVersion !== 1 || typeof e.id !== 'string' || typeof e.sessionId !== 'string' || !USAGE_UUID.test(e.id) || !USAGE_UUID.test(e.sessionId)
    || (e.flowId !== undefined && !USAGE_UUID.test(e.flowId)) || !USAGE_EVENT_NAMES.includes(e.name)
    || typeof e.appVersion !== 'string' || typeof e.build !== 'string'
    || !['ios','web'].includes(e.platform) || !/^(unknown|\d{1,4}\.\d{1,4}\.\d{1,4}([-+][0-9A-Za-z.]{1,24})?)$/.test(e.appVersion)
    || !/^(web|unknown|\d{1,12})$/.test(e.build) || typeof e.occurredAt !== 'string' || e.occurredAt.length>40
    || !Number.isFinite(Date.parse(e.occurredAt)) || !e.properties || typeof e.properties !== 'object' || Array.isArray(e.properties)) return null;
  for (const [key,v] of Object.entries(e.properties)) {
    if (!properties[e.name].includes(key)) return null;
    if (['durationMs','resultCount','peopleCount','dropped','attempts'].includes(key)) {
      if (typeof v !== 'number' || !Number.isInteger(v) || v<0 || v>(key==='durationMs' ? 120000 : 10000)) return null;
    } else if (key === 'ok') { if (typeof v !== 'boolean') return null; }
    else if (key === 'action') { if (!USAGE_ACTIONS.includes(v as typeof USAGE_ACTIONS[number])) return null; }
    else if (key === 'errorCode') { if (!codes.includes(String(v))) return null; }
    else if (key === 'source') { if (!['catalog','people','popular','scan'].includes(String(v))) return null; }
    else if (key === 'step') { if (!['profile','picks','complete'].includes(String(v))) return null; }
    else if (key === 'kind') { if (!['ranking','creation'].includes(String(v))) return null; }
    else if (key === 'bevId' || key === 'requestId') { if (typeof v !== 'string' || !USAGE_UUID.test(v)) return null; }
    else if (key === 'categoryId') { if (!['soda','diet_soda','juice','water','sparkling_water','energy','coffee','tea','boba','sports','smoothie','beer','wine','spirits_cocktails','hard_seltzer','cider','milk','other'].includes(String(v))) return null; }
  }
  if (['comparison_start','comparison_complete','draft_save','draft_resume','draft_complete'].includes(e.name) && !e.flowId) return null;
  return { ...e, properties: { ...e.properties } };
}
