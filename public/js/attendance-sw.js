
/* DARSI: Offline attendance + QR library + automatic sync */

const CACHE_NAME = 'darsi-offline-attendance-v12';

const ATTENDANCE_URL = '/attendance.html';

// ملفات أساسية للعمل دون إنترنت
const APP_SHELL = [
  '/',
  '/index.html',
  ATTENDANCE_URL,
  '/attendance.webmanifest',
  '/study.html',
  '/js/jsQR.js'
];

/* =========================
   INSTALL
========================= */

self.addEventListener('install', event => {
  event.waitUntil((async () => {

    const cache = await caches.open(CACHE_NAME);

    for (const url of APP_SHELL) {
      try {
        const response = await fetch(url, {
          cache: 'reload'
        });

        if (response.ok) {
          await cache.put(url, response);
        }
      } catch (error) {
        console.warn('Cache failed:', url);
      }
    }

    await self.skipWaiting();

  })());
});


/* =========================
   ACTIVATE
========================= */

self.addEventListener('activate', event => {
  event.waitUntil((async () => {

    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key =>
          key.startsWith('darsi-offline-attendance-') &&
          key !== CACHE_NAME
        )
        .map(key => caches.delete(key))
    );

    await self.clients.claim();

  })());
});


/* =========================
   FETCH
========================= */

self.addEventListener('fetch', event => {

  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  // لا تتدخل خدمة الحضور في تحميل واجهة دَرسي الرئيسية أو اختيار المختبرات.
  // تُترك هذه الصفحات للمتصفح والخادم مباشرةً لتجنب عرض نسخة مخزنة قديمة.
  if (request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html')) return;

  // لا نخزن استجابات API
  if (url.pathname.startsWith('/api/')) return;

  // الصفحة الرئيسية وصفحة الحضور
  if (
    request.mode === 'navigate' &&
    (
      url.pathname === ATTENDANCE_URL ||
      url.pathname === '/attendance' ||
      url.pathname === '/study.html' ||
      url.pathname === '/study' ||
      url.pathname === '/' ||
      url.pathname === '/index.html'
    )
  ) {

    event.respondWith((async () => {

      const cache = await caches.open(CACHE_NAME);

      const isUsefulPage = async response => {

        if (!response || !response.ok) return false;

        const type = response.headers.get('content-type') || '';

        if (!type.includes('text/html')) return true;

        const body = await response.clone().text().catch(() => '');

        return !/تعذر الاتصال بالخادم|تعذر الاتصال بالمنصة|تعذر الاتصال حالياً|502 Bad Gateway|503 Service Unavailable/i.test(body);
      };

      try {

        const response = await fetch(request);

        if (await isUsefulPage(response)) {

          const target =
            (url.pathname === '/study.html' ||
             url.pathname === '/study')
              ? '/study.html'
              : ATTENDANCE_URL;

          if (
            target === ATTENDANCE_URL &&
            (
              url.pathname === '/' ||
              url.pathname === '/index.html'
            )
          ) {

            const attendance = await fetch(
              ATTENDANCE_URL,
              { cache: 'no-cache' }
            ).catch(() => null);

            if (attendance && attendance.ok) {
              await cache.put(
                ATTENDANCE_URL,
                attendance.clone()
              );
            }

          } else {

            await cache.put(target, response.clone());

          }

          return response;
        }

      } catch (error) {}

      // عند انقطاع الإنترنت
      return (
        await cache.match(ATTENDANCE_URL)
      ) || (
        await cache.match('/study.html')
      ) || new Response(

        '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>دَرسي - الحضور</title><body style="font-family:system-ui;text-align:center;padding:28px;background:#eef7f4;color:#17332e"><h2>📷 تسجيل الحضور</h2><p>صفحة الحضور غير محفوظة على هذا الهاتف بعد.</p><p>اتصل بالإنترنت وافتح المنصة مرة واحدة لتحضيرها للعمل دون اتصال.</p></body></html>',

        {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8'
          }
        }

      );

    })());

    return;
  }


  // تخزين الملفات الثابتة ومنها مكتبة QR
  event.respondWith((async () => {

    const cache = await caches.open(CACHE_NAME);

    try {

      const response = await fetch(request);

      if (response && response.ok) {

        await cache.put(
          request,
          response.clone()
        );

      }

      return response;

    } catch (error) {

      return (
        await cache.match(request, {
          ignoreSearch: true
        })
      ) || Response.error();

    }

  })());

});


/* =========================
   DATABASE
========================= */

function openDb() {

  return new Promise((resolve, reject) => {

    const request = indexedDB.open(
      'darsi-attendance-offline',
      1
    );

    request.onupgradeneeded = () => {

      if (
        !request.result.objectStoreNames.contains('queue')
      ) {

        request.result.createObjectStore(
          'queue',
          {
            keyPath: 'id',
            autoIncrement: true
          }
        );

      }

    };

    request.onsuccess = () => resolve(request.result);

    request.onerror = () => reject(request.error);

  });

}


/* =========================
   SYNC ATTENDANCE
========================= */

async function syncQueue() {

  const db = await openDb();

  try {

    const items = await new Promise((resolve, reject) => {

      const request = db
        .transaction('queue', 'readonly')
        .objectStore('queue')
        .getAll();

      request.onsuccess = () => resolve(request.result);

      request.onerror = () => reject(request.error);

    });

    let sent = 0;

    for (const item of items) {

      let response;

      try {

        response = await fetch(
          '/api/study/attendance/checkin',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json'
            },
            body: JSON.stringify(item.payload)
          }
        );

      } catch (error) {

        throw new Error('Offline; retry later');

      }

      // لا نحذف السجل عند رفض الخادم
      if (!response.ok) {

        const detail = await response.text().catch(() => '');

        throw new Error(
          detail || ('Attendance sync rejected: HTTP ' + response.status)
        );

      }

      // حذف السجل بعد نجاح الاستجابة فقط
      await new Promise((resolve, reject) => {

        const tx = db.transaction(
          'queue',
          'readwrite'
        );

        tx.objectStore('queue').delete(item.id);

        tx.oncomplete = resolve;

        tx.onerror = () => reject(tx.error);

      });

      sent++;

    }

    const clients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    clients.forEach(client => {

      client.postMessage({
        type: 'DARSI_ATTENDANCE_SYNCED',
        count: sent
      });

    });

  } finally {

    db.close();

  }

}


/* =========================
   BACKGROUND SYNC
========================= */

self.addEventListener('sync', event => {

  if (event.tag === 'darsi-attendance-sync') {

    event.waitUntil(syncQueue());

  }

});


/* =========================
   MESSAGE SYNC
========================= */

self.addEventListener('message', event => {

  if (
    event.data &&
    event.data.type === 'DARSI_SYNC_ATTENDANCE'
  ) {

    event.waitUntil(syncQueue());

  }

});
