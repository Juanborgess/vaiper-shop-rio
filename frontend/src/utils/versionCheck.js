const VERSION_RELOAD_KEY = 'vaiper_version_reload';

export async function purgeCachesAndReload() {
  try {
    const prev = sessionStorage.getItem(VERSION_RELOAD_KEY);
    if (prev && Date.now() - Number(prev) < 15000) {
      return;
    }
    sessionStorage.setItem(VERSION_RELOAD_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }

  try {
    if ('caches' in window) {
      const names = await window.caches.keys();
      await Promise.all(names.map((name) => window.caches.delete(name)));
    }
  } catch {
    // ignore cache errors
  }

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister()));
    }
  } catch {
    // ignore sw errors
  }

  window.location.reload();
}

export async function checkForNewAppVersion() {
  if (typeof window === 'undefined') return false;
  const currentBuild = typeof __APP_BUILD_VERSION__ !== 'undefined' ? __APP_BUILD_VERSION__ : null;
  if (!currentBuild) return false;

  try {
    const resp = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) return false;
    const data = await resp.json();
    if (data?.version && String(data.version) !== String(currentBuild)) {
      await purgeCachesAndReload();
      return true;
    }
  } catch {
    // ignore transient offline/network error
  }
  return false;
}
