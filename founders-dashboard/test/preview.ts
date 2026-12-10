import { DashboardController } from '../src/controller';
import { mountDashboard } from '../src/mount';
import { downloadCsv } from '../src/storage';
import { PREVIEW_NOW, SYNTHETIC_ANALYTICS_FIXTURE, fixtureApi } from './fixtures';

// Separate entry point: the production build rejects any test/ input in its module graph.
const root = document.querySelector<HTMLElement>('#app')!;
root.dataset.fixture = SYNTHETIC_ANALYTICS_FIXTURE;
const { api } = fixtureApi(new URLSearchParams(location.search).get('state') ?? 'ready');
mountDashboard(root, new DashboardController(api, { now: () => PREVIEW_NOW, clearAuth: () => {}, download: downloadCsv }), { now: () => PREVIEW_NOW, preview: true });
