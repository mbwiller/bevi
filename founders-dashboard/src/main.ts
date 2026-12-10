import { createBeviApi } from '@bevi/api';
import { DashboardController } from './controller';
import { mountDashboard } from './mount';
import { dashboardStorage, downloadCsv } from './storage';

declare const __PUBLIC_CONFIG__: { url: string; publishableKey: string };
const root = document.querySelector<HTMLElement>('#app')!;
try {
  let storage: Storage | null = null;
  try { storage = window.sessionStorage; } catch { /* Use memory-only sessions if storage is disabled. */ }
  const auth = dashboardStorage(storage);
  const api = createBeviApi({ ...__PUBLIC_CONFIG__, authStorage: auth.adapter, authStorageKey: auth.storageKey });
  const controller = new DashboardController(api, { clearAuth: auth.clear, forgetTransientAuth: auth.forgetMemory, download: downloadCsv });
  mountDashboard(root, controller);
} catch {
  root.textContent = 'Bevi reporting could not start. Reload the page or contact a founder.';
  root.setAttribute('role', 'alert');
}
