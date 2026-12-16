// LDGraph as an installed app: the Install button, quiet updates that keep the
// project and undo history, opening files from the computer, and lasting storage.
// Follows the same approach as ScottPDF.

import { t } from './i18n';
import { registerSW } from 'virtual:pwa-register';
import { keepWorkForReload, restoreSession } from './model/store';
import { useUI } from './model/ui';
import { openAndReport } from './io/projectFile';
import { APP_NAME } from './brand';

export const VERSION = __APP_VERSION__;
const VERSION_KEY = 'ldgraph.version';
const toast = (text: string) => useUI.getState().toast(text);

// ---- Install ---------------------------------------------------------------------

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let installPrompt: InstallPrompt | null = null;

export function isInstalled(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

/** How this browser installs web apps, for when it offers no install prompt. */
export function installHelp(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'In Safari, tap the Share button, then “Add to Home Screen”.';
  if (/Android/.test(ua)) return 'In Chrome, open the ⋮ menu and choose “Install app”.';
  if (/Edg\//.test(ua)) return `In Edge, open the … menu, then Apps › “Install ${APP_NAME}”.`;
  if (/Chrome\//.test(ua)) return 'In Chrome, click the install icon at the right of the address bar, or open the ⋮ menu › “Cast, save and share” › “Install page as app”.';
  if (/Firefox\//.test(ua)) return `Firefox doesn't install web apps. ${APP_NAME} works fully in this tab, and offline once loaded. Open it in Chrome or Edge to install it.`;
  if (/Safari\//.test(ua)) return 'In Safari on a Mac (macOS 14 or later), choose File › “Add to Dock”.';
  return `Open ${APP_NAME} in Chrome or Edge to install it as an app.`;
}

/** The browser's own install prompt when it offers one; otherwise null and the caller shows installHelp(). */
export async function install(): Promise<'installed' | 'dismissed' | 'help'> {
  if (!installPrompt) return 'help';
  const p = installPrompt;
  installPrompt = null;
  await p.prompt();
  const { outcome } = await p.userChoice;
  if (outcome === 'accepted') toast(t('Installed. Open {app} from your Start menu, Dock or app list.', { app: APP_NAME }));
  return outcome === 'accepted' ? 'installed' : 'dismissed';
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e as InstallPrompt;
  useUI.getState().setCanInstall(!isInstalled());
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  useUI.getState().setCanInstall(false);
});

// ---- Updates ---------------------------------------------------------------------

let applyUpdate: ((reload?: boolean) => Promise<void>) | null = null;
let updateWaiting = false;
const startedAt = Date.now();

/**
 * Keep the app up to date without getting in the way. A new version is applied
 * on its own right after launch, or while the app is in the background. The
 * project autosaves, so it and its undo history come back after the reload.
 * Until then an Update button is shown for anyone who wants it sooner.
 */
export function watchForUpdates(): void {
  if (!('serviceWorker' in navigator)) return;
  let lastCheck = Date.now();
  applyUpdate = registerSW({
    immediate: true,
    onNeedRefresh() {
      updateWaiting = true;
      if (Date.now() - startedAt < 8000) void updateNow();
      else useUI.getState().setUpdateReady(true);
    },
    onOfflineReady() {
      toast(t('{app} is ready to work offline.', { app: APP_NAME }));
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => {
        lastCheck = Date.now();
        void reg.update().catch(() => {});
      };
      // Look for a new version every hour, and when coming back after a while.
      setInterval(check, 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Date.now() - lastCheck > 10 * 60 * 1000) check();
      });
    },
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && updateWaiting) void updateNow();
  });
}

/** Save everything, switch to the new version, and come back to the same sheet. */
export async function updateNow(): Promise<void> {
  if (!applyUpdate) return;
  if (!(await keepWorkForReload())) {
    toast(t("The update is waiting: this browser couldn't save your project. Use Save to keep a copy first."));
    return;
  }
  updateWaiting = false;
  useUI.getState().setUpdateReady(false);
  navigator.serviceWorker?.addEventListener('controllerchange', () => location.reload(), { once: true });
  setTimeout(() => location.reload(), 4000);
  await applyUpdate(true);
}

// ---- Start-up ----------------------------------------------------------------------

export async function startApp(): Promise<void> {
  const restored = await restoreSession();
  let last: string | null = null;
  try {
    last = localStorage.getItem(VERSION_KEY);
    localStorage.setItem(VERSION_KEY, VERSION);
  } catch {
    /* storage unavailable */
  }
  if (last && last !== VERSION) {
    setTimeout(() => toast(restored ? t("Updated to {app} {v}. Your project is right where you left it. See What's new.", { app: APP_NAME, v: VERSION }) : t("Updated to {app} {v}. See What's new.", { app: APP_NAME, v: VERSION })), 300);
  }
  useUI.getState().setCanInstall(!isInstalled() && !!installPrompt);
  watchForUpdates();
  void keepStorage();

  // Files opened from the computer with the installed app.
  window.launchQueue?.setConsumer(async (params) => {
    for (const h of params.files ?? []) await openAndReport(await h.getFile(), h);
  });
}

/** Ask the browser to keep LDGraph's storage even when the disk is low. */
async function keepStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
