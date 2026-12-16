/* DARSI offline app shell + attendance queue */
const CACHE_NAME = 'darsi-offline-v3';
const APP_SHELL = [
  '/',
  '/study.html',
  '/attendance.html',
  '/attendance.webmanifest',
  '/challenges-data.js',
  '/physics-game-data.js',
  '/laws-3d-data.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache resources individually so one optional/missing asset won't abort installation.
    await Promise.all(APP_SHELL.map(async url => {
      try {
        const response = await fetch(url, {cache: 'reload'});
        if (response.ok) await cache.put(url, response);
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('darsi-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // API calls must never be faked from cache; they need a real connection.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const path = url.pathname;
          if (path === '/' || path.endsWith('/study.html') || path.endsWith('/attendance.html')) {
            await cache.put(path, response.clone());
          }
        }
        return response;
      } catch (_) {
        const exact = await cache.match(request, {ignoreSearch: true});
        if (exact) return exact;
        if (url.pathname === '/' || url.pathname.endsWith('/study') || url.pathname.endsWith('/study.html')) {
          return (await cache.match('/study.html')) || (await cache.match('/')) || Response.error();
        }
        if (url.pathname.endsWith('/attendance.html')) {
          return (await cache.match('/attendance.html')) || Response.error();
        }
        return (await cache.match('/study.html')) || Response.error();
      }
    })());
    return;
  }

  // Cache same-origin app assets as they are successfully downloaded.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response && response.ok && !url.pathname.startsWith('/api/')) {
        await cache.put(request, response.clone());
      }
      return response;
    } catch (_) {
      const cached = await cache.match(request, {ignoreSearch: true});
      return cached || Response.error();
    }
  })());
});

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('darsi-attendance-offline', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('queue', {keyPath: 'id', autoIncrement: true});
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
      const response = await fetch('/api/study/attendance/checkin', {
        method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(item.payload)
      });
      if (response.ok || response.status === 409) {
        await new Promise((resolve, reject) => {
          const tx = db.transaction('queue', 'readwrite');
          tx.objectStore('queue').delete(item.id);
          tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
        });
      } else if (response.status >= 500) {
        throw new Error('Server temporarily unavailable');
      } else {
        // Keep rejected records for manual recovery rather than silently deleting them.
        throw new Error('Attendance sync rejected');
      }
    }
  } finally { db.close(); }
}
self.addEventListener('sync', event => {
  if (event.tag === 'darsi-attendance-sync') event.waitUntil(syncQueue());
});
