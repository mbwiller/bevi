export function watchUsageVisibility(listener: (visible: boolean) => void): () => void {
  if (typeof document==='undefined') { listener(false); return () => {}; }
  const update=() => listener(document.visibilityState==='visible');
  update(); document.addEventListener('visibilitychange',update);
  return () => document.removeEventListener('visibilitychange',update);
}
