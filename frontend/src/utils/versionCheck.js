let lastCheckTs = 0;

export function cleanCacheBustQueryParam() {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_v')) {
      url.searchParams.delete('_v');
      const cleaned = url.pathname + (url.search ? url.search : '') + url.hash;
      window.history.replaceState(null, '', cleaned);
    }
  } catch {
    // ignore history errors
  }
}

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

  // Atualiza Service Worker sem dar unregister() para não apagar assinatura Web Push do Admin
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
    }
  } catch {
    // ignore sw errors
  }

  try {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('_v', String(targetVersion || Date.now()));
    window.location.replace(nextUrl.toString());
  } catch {
    window.location.reload();
  }
}

export async function checkForNewAppVersion(force = false) {
  if (typeof window === 'undefined') return false;
  const now = Date.now();
  if (!force && now - lastCheckTs < 4000) return false;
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
