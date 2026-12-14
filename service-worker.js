const SHELL_CACHE = "wordwell-shell-v2";
const DICTIONARY_CACHE = "wordwell-dictionary-v1";
const APP_SHELL = [
  "./",
  "./index.html",
  "./Style.css",
  "./Script.js",
  "./manifest.webmanifest",
  "./icons/wordwell.svg",
  "./icons/wordwell-192.png",
  "./icons/wordwell-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith("wordwell-shell-") && key !== SHELL_CACHE)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin === self.location.origin && request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          try {
            const cache = await caches.open(SHELL_CACHE);
            await cache.put(request, response.clone());
          } catch (error) {
            console.warn("Could not refresh the offline app shell.", error);
          }
        }
        return response;
      } catch {
        return (await caches.match(request)) || caches.match("./index.html");
      }
    })());
    return;
  }

  if (url.hostname === "api.dictionaryapi.dev") {
    event.respondWith((async () => {
      const cached = await caches.match(request, { cacheName: DICTIONARY_CACHE });
      try {
        const response = await fetch(request);
        if (response.ok) {
          try {
            const cache = await caches.open(DICTIONARY_CACHE);
            await cache.put(request, response.clone());
          } catch (error) {
            console.warn("Could not save this dictionary entry for offline use.", error);
          }
        }
        return response;
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      try {
        const response = await fetch(request);
        if (response.ok) {
          try {
            const cache = await caches.open(SHELL_CACHE);
            await cache.put(request, response.clone());
          } catch (error) {
            console.warn("Could not save an app resource for offline use.", error);
          }
        }
        return response;
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })());
  }
});
