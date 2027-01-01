/* Menampilkan kabar pesanan saat tab Moora POS ditutup. Isinya dikirim server self order lewat FCM. */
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
