// Web has no notification settings or region monitoring.
export async function nearbySession(_userId?: string) {}
export async function quietNearbyToday() {}
export async function refreshNearby(_paused?: boolean) {}
export async function refreshSavedNearby() {}
export async function reminderPosition() {
  return null;
}
export async function savedReminder(_owner: string) {
  return null;
}
