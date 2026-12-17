/* DARSI: offline attendance page and queued attendance sync */
const CACHE_NAME = 'darsi-offline-attendance-v7';
const ATTENDANCE_URL = '/attendance.html';
const APP_SHELL = [ATTENDANCE_URL, '/attendance.webmanifest', '/study.html'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Attendance is the essential offline page. Cache it before activating.
    for (const url of APP_SHELL) {
      try {
        const response = await fetch(url, {cache: 'reload'});
        if (response.ok) await cache.put(url, response);
      } catch (_) {}
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('darsi-offline-attendance-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // Never fake server responses.

  if (request.mode === 'navigate' && (url.pathname === ATTENDANCE_URL || url.pathname === '/attendance')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) { await cache.put(ATTENDANCE_URL, response.clone()); return response; }
        // Hosting error pages must not replace the working attendance shell.
        return (await cache.match(ATTENDANCE_URL)) || response;
      } catch (_) {
        // Ignore the QR token query string: the HTML shell is the same for every session.
        return (await cache.match(ATTENDANCE_URL)) || new Response('صفحة الحضور غير محفوظة بعد. افتحها مرة واحدة بالإنترنت ثم أعد المحاولة.', {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}});
      }
    })());
    return;
  }


  if (request.mode === 'navigate' && (url.pathname === '/study.html' || url.pathname === '/study' || url.pathname === '/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) { await cache.put('/study.html', response.clone()); return response; }
        return (await cache.match(ATTENDANCE_URL)) || (await cache.match('/study.html')) || response;
      } catch (_) {
        return (await cache.match(ATTENDANCE_URL)) || (await cache.match('/study.html')) || Response.error();
      }
    })());
    return;
  }

  // Cache same-origin static files when successfully downloaded; do not cache API data.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response.clone());
      return response;
    } catch (_) {
      return (await cache.match(request, {ignoreSearch: true})) || Response.error();
    }
  })());
});

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('darsi-attendance-offline', 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('queue')) request.result.createObjectStore('queue', {keyPath: 'id', autoIncrement: true});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function syncQueue() {
  const db = await openDb();
  try {
    const items = await new Promise((resolve, reject) => {
      const request = db.transaction('queue', 'readonly').objectStore('queue').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    for (const item of items) {
      let response;
      try {
        response = await fetch('/api/study/attendance/checkin', {
          method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(item.payload)
        });
      } catch (_) { throw new Error('Offline; retry later'); }
      // 409 means the server already has this device's attendance, so it is safe to clear.
      if (response.ok || response.status === 409) {
        await new Promise((resolve, reject) => {
          const tx = db.transaction('queue', 'readwrite');
          tx.objectStore('queue').delete(item.id);
          tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
        });
      } else {
        const detail = await response.text().catch(() => '');
        throw new Error(detail || 'Attendance sync rejected');
      }
    }
    const clients = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    clients.forEach(client => client.postMessage({type: 'DARSI_ATTENDANCE_SYNCED', count: items.length}));
  } finally { db.close(); }
}
self.addEventListener('sync', event => {
  if (event.tag === 'darsi-attendance-sync') event.waitUntil(syncQueue());
});
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'DARSI_SYNC_ATTENDANCE') event.waitUntil(syncQueue());
});
