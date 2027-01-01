// Service Worker do Tempo Bom — cache do "shell" para abrir offline.
const CACHE = "tempobom-v18-brand";
const SHELL = ["./", "./index.html", "./styles.css", "./app.js", "./manifest.json",
  "./assets/jcsolutions-logo-transparent.png", "./icon.svg", "./icon-192.png", "./icon-512.png", "./icon-512-maskable.png", "./apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

// Apaga só versões antigas do Tempo Bom: no GitHub Pages, outros apps dividem este espaço.
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("tempobom-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Push recebido do servidor: mostra a notificação.
self.addEventListener("push", (e) => {
  let d = { title: "Tempo Bom", body: "Novidade sobre o tempo.", tag: "tb", url: "./" };
  try { if (e.data) d = Object.assign(d, e.data.json()); } catch { if (e.data) d.body = e.data.text(); }
  e.waitUntil(self.registration.showNotification(d.title, {
    body: d.body,
    tag: d.tag,
    renotify: true,
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    lang: "pt-BR",
    data: { url: d.url || "./" },
  }));
});

// Clique na notificação: foca uma aba aberta ou abre o app.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cls) => {
      for (const c of cls) { if ("focus" in c) return c.focus(); }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);

  // Recursos externos (APIs, mapas, CDN): sempre rede, dados sempre frescos.
  if (url.origin !== self.location.origin) {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
    return;
  }

  // Funções do Netlify (alertas, notícias): sempre rede. Um alerta guardado
  // no cache esconderia os avisos novos.
  if (url.pathname.startsWith("/.netlify/")) return;

  // Shell (mesma origem): cache primeiro, rede como reserva.
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match("./index.html")))
  );
});
