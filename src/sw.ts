/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute, createHandlerBoundToURL } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { clientsClaim } from 'workbox-core';
import { KEYS, kvGet, kvSet } from './db';
import { todayISO } from './dates';
import { dueReminders, type ReminderLog } from './reminders-core';
import { DEFAULT_SETTINGS, type Settings, type Week } from './types';

declare const self: ServiceWorkerGlobalScope;

// Take over immediately so a new version reaches open tabs without closing them all.
self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// Exercise photos: cache-first in their own cache (no cap: the set is fixed, about 1.6 MB).
// The gym screen warms it in the background, so the photos also work offline.
const EX = 'ex-v1';
registerRoute(({ url, request }) => request.method === 'GET' && url.origin === self.location.origin && /\/exercises\/[^/]+\.webp$/.test(url.pathname), async ({ request }) => {
  const cache = await caches.open(EX);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
});

// Pictures left out of the precache (mascot faces and badges, team posts, screenshots): cache-first once seen,
// so they still show offline after the first visit. Bounded so the cache can't grow without limit.
const PICS = 'pics-v1';
const PIC_PATH = /\/(mascots\/(faces|acc)|team|install|shots(-en)?)\/[^/]+\.webp$|\/demo(-en)?-poster\.webp$/;
registerRoute(({ url, request }) => request.method === 'GET' && url.origin === self.location.origin && PIC_PATH.test(url.pathname), async ({ request }) => {
  const cache = await caches.open(PICS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) {
    await cache.put(request, res.clone());
    const keys = await cache.keys();
    for (const k of keys.slice(0, Math.max(0, keys.length - 250))) await cache.delete(k);
  }
  return res;
});

self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

async function backgroundCheck() {
  const settings = { ...DEFAULT_SETTINGS, ...((await kvGet<Partial<Settings>>(KEYS.settings)) ?? {}) };
  const weeks = (await kvGet<Record<string, Week>>(KEYS.weeks)) ?? {};
  const log = (await kvGet<ReminderLog>(KEYS.reminderLog)) ?? {};
  const today = todayISO();
  const due = dueReminders(new Date(), today, settings, weeks, log);
  for (const r of due) {
    await self.registration.showNotification(r.title, { body: r.body, tag: r.kind, icon: 'icons/icon-192.png', lang: 'he', dir: 'rtl' });
    log[r.kind] = today;
  }
  if (due.length) await kvSet(KEYS.reminderLog, log);
}

self.addEventListener('periodicsync', (e: any) => {
  if (e.tag === 'reminders') e.waitUntil(backgroundCheck());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return (c as WindowClient).focus();
      return self.clients.openWindow('./');
    }),
  );
});
