// Deliberately stores nothing. Every page, score and image comes from the
// network, so an installed app can never show an old score. The only job here is
// a friendly page when there is no connection, and that page is in this file.

const MARK = `<svg viewBox="5 5 54 54" width="96" height="96" aria-hidden="true"><path fill="#5F7FA6" d="M19 8H45A14 14 0 0 1 59 22V36A14 14 0 0 1 49 49.42V51.5A4.5 4.5 0 0 1 40 51.5V50H24V51.5A4.5 4.5 0 0 1 15 51.5V49.42A14 14 0 0 1 5 36V22A14 14 0 0 1 19 8Z"/><path fill="#FBE3A6" d="M28.36 16.1A13 13 0 1 0 42.45 32.75A11 11 0 0 1 28.36 16.1Z"/></svg>`;

const OFFLINE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#FBF5EA"><title>You're offline | Little Screen</title>
<style>body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box;background:#FBF5EA;color:#2E2A3F;font:400 17px/1.5 Nunito,system-ui,sans-serif}h1{font:600 28px/1.2 Fraunces,Georgia,serif;margin:20px 0 8px}p{margin:0 0 24px;max-width:320px;color:#4A4660}button{min-height:48px;padding:0 28px;border:0;border-radius:40px;background:#EE9A55;color:#2E2A3F;font:700 17px Nunito,system-ui,sans-serif;cursor:pointer}button:focus-visible{outline:2px solid #4A6A90;outline-offset:2px}</style></head>
<body>${MARK}<h1>You're offline</h1><p>Little Screen needs a connection to show up-to-date scores. This page will reload when you're back online.</p><button onclick="location.reload()">Try again</button>
<script>addEventListener("online",function(){location.reload()})</script></body></html>`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key); // left by older versions
    // Lets the page request start without waiting for this worker to wake up.
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return; // the browser handles everything else
  event.respondWith((async () => {
    try {
      return (await event.preloadResponse) || (await fetch(event.request));
    } catch {
      return new Response(OFFLINE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
  })());
});
