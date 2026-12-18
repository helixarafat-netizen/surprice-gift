self.addEventListener('push', (event) => {
  let payload = {
    title: "Surprice Gift For Anisha's 💗",
    body: 'A special love reminder is waiting for you!',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'anisha-special-day',
    data: { url: '/', type: 'special' },
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || '/pwa-192x192.png',
      badge: payload.badge || '/pwa-192x192.png',
      tag: payload.tag || 'anisha-special-day',
      renotify: true,
      vibrate: [180, 90, 180],
      data: payload.data || { url: '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetData = event.notification.data || {};
  const targetUrl = targetData.url || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            client.postMessage({
              type: 'SPECIAL_DAY_NOTIFICATION_CLICK',
              data: targetData,
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
