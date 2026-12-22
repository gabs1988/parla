/* Service worker do Parla!: guarda o app no celular para funcionar sem internet.
   A cada versão nova do app, aumente VERSAO: o celular baixa a versão nova e mostra
   "Nova versão disponível". As frases e o histórico ficam no IndexedDB e não são afetados. */

const VERSAO = "parla-v1";
const ARQUIVOS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/estilo.css",
  "./js/correcao.js",
  "./js/historico.js",
  "./js/armazenamento.js",
  "./js/app.js",
  "./icones/icone-192.png",
  "./icones/icone-512.png",
  "./icones/icone-maskable-512.png",
  "./icones/icone-180.png",
];

self.addEventListener("install", ev => {
  ev.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)));
});

self.addEventListener("activate", ev => {
  ev.waitUntil((async () => {
    for (const nome of await caches.keys()) if (nome !== VERSAO) await caches.delete(nome);
    await self.clients.claim();
  })());
});

self.addEventListener("message", ev => {
  if (ev.data === "atualizar") self.skipWaiting();
});

self.addEventListener("fetch", ev => {
  if (ev.request.method !== "GET") return;
  ev.respondWith((async () => {
    const cache = await caches.open(VERSAO);
    const guardado = await cache.match(ev.request, { ignoreSearch: true });
    if (guardado) return guardado;
    try {
      return await fetch(ev.request);
    } catch (e) {
      if (ev.request.mode === "navigate") return cache.match("./index.html");
      throw e;
    }
  })());
});
