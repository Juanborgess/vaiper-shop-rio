let lastCheckTs = 0;

export async function purgeCachesAndReload(targetVersion = 'latest') {
  const guardKey = `vaiper_v_reload_${String(targetVersion)}`;
  try {
    const prev = sessionStorage.getItem(guardKey);
    if (prev && Date.now() - Number(prev) < 15000) {
      return;
    }
    sessionStorage.setItem(guardKey, String(Date.now()));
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

  try {
    await fetch(window.location.href, { cache: 'reload' });
  } catch {
    // ignore network error before reload
  }

  window.location.reload();
}

export async function checkForNewAppVersion(force = false) {
  if (typeof window === 'undefined') return false;
  const now = Date.now();
  if (!force && now - lastCheckTs < 5000) return false;
  lastCheckTs = now;

  const currentBuild = typeof __APP_BUILD_VERSION__ !== 'undefined' ? __APP_BUILD_VERSION__ : null;
  if (!currentBuild) return false;

  try {
    const resp = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) return false;
    const data = await resp.json();
    if (data?.version && String(data.version) !== String(currentBuild)) {
      await purgeCachesAndReload(data.version);
      return true;
    }
  } catch {
    // ignore transient offline/network error
  }
  return false;
}
