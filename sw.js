// 안드로이드 크롬은 페이지에서 바로 알림을 띄울 수 없어서, 알림 표시용 서비스워커가 필요하다.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// 알림을 누르면 열려 있는 뷰어 화면으로 이동
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const viewer = windows.find((w) => w.url.includes('viewer.html'));
    if (viewer) return viewer.focus();
    return self.clients.openWindow('viewer.html');
  })());
});
