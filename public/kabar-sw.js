/*
 * Service worker Moora POS versi web: menyimpan berkas aplikasi supaya tetap terbuka tanpa internet, dan
 * menampilkan kabar pesanan saat tabnya ditutup. Data toko tidak disimpan di sini, itu tugas Firestore.
 */
const CACHE = 'moora-web';
const PAGE = '/';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(self.clients.claim()),
);

const isPage = (response) =>
  (response.headers.get('content-type') || '').includes('text/html');

/** Berkas yang hilang dijawab halaman HTML oleh server, jadi jangan sampai tersimpan sebagai skrip. */
async function keep(cache, url) {
  const response = await fetch(url);
  if (response.ok && !isPage(response)) await cache.put(url, response.clone());
  return response;
}

/** Mengunduh semua berkas versi terbaru satu per satu, lalu membuang berkas versi lama. */
async function saveApp() {
  const list = await fetch('/aset.json', { cache: 'no-store' });
  if (!list.ok || isPage(list)) return;
  const files = new Set(await list.json());
  const cache = await caches.open(CACHE);
  const page = await fetch(PAGE, { cache: 'no-store' });
  if (page.ok) await cache.put(PAGE, page);
  const saved = new Set(
    (await cache.keys()).map((request) => new URL(request.url).pathname),
  );
  for (const file of files) if (!saved.has(file)) await keep(cache, file);
  for (const file of saved)
    if (file.startsWith('/assets/') && /\.(js|css)$/.test(file) && !files.has(file))
      await cache.delete(file);
}

self.addEventListener('message', (event) => {
  if (event.data === 'simpan') event.waitUntil(saveApp().catch(() => undefined));
});

/** Halaman selalu dari jaringan supaya versinya terbaru. Simpanan dipakai saat jaringan putus atau terlalu lambat. */
async function openPage(request) {
  const saved = await caches.match(PAGE);
  if (!saved) return fetch(request);
  return fetch(request, { signal: AbortSignal.timeout(5000) }).catch(
    () => saved,
  );
}

async function openFile(event) {
  const { pathname } = new URL(event.request.url);
  const cache = await caches.open(CACHE);
  const saved = await cache.match(pathname);
  if (!saved) return keep(cache, pathname);
  // Nama berkas di /assets/ berubah tiap versi. Logo dan suara tidak, jadi diperbarui di latar.
  if (!pathname.startsWith('/assets/'))
    event.waitUntil(keep(cache, pathname).catch(() => undefined));
  return saved;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') event.respondWith(openPage(request));
  else if (
    !url.search &&
    !request.headers.has('range') &&
    /\.(js|css|woff2|svg|png|ico)$/.test(url.pathname) &&
    url.pathname !== '/kabar-sw.js'
  )
    event.respondWith(openFile(event));
});

self.addEventListener('push', (event) => {
  const { data = {} } = event.data ? event.data.json() : {};
  if (!data.title) return;
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((list) => {
        // Halaman yang sedang dilihat sudah menampilkan kabarnya sendiri.
        if (list.some((client) => client.visibilityState === 'visible'))
          return undefined;
        return self.registration.showNotification(data.title, {
          body: data.body || '',
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: `moora-${data.tag || 'kabar'}`,
          renotify: true,
          vibrate: [300, 150, 300],
          data: { url: data.url || '/admin' },
        });
      }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(
    event.notification.data?.url || '/admin',
    self.location.origin,
  );
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((list) => {
        const open = list[0];
        if (!open) return self.clients.openWindow(url.href);
        open.postMessage({ mooraUrl: url.pathname + url.search });
        return open.focus();
      }),
  );
});
