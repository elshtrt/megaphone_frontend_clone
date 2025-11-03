// Note: Workbox is injected by the build process (vue-cli-plugin-pwa)
// Vue CLI v4 uses Workbox v4 which creates __precacheManifest
// Vue CLI v5+ uses Workbox v6 which creates __WB_MANIFEST
// The build will inject Workbox before this file runs

// Use native service worker APIs (recommended)
self.skipWaiting();
// Note: clients.claim() is called in activate event after activation

// Precaching with proper cache busting
// Support both v4 (__precacheManifest) and v6+ (__WB_MANIFEST) formats
const manifest = self.__WB_MANIFEST || self.__precacheManifest;

if (manifest && Array.isArray(manifest) && manifest.length > 0) {
  workbox.precaching.precacheAndRoute(manifest);
} else {
  console.warn('🔄 [CACHE BUST] ⚠️ Service worker manifest not found or empty. Precaching skipped.');
  console.log('🔄 [CACHE BUST] __WB_MANIFEST:', self.__WB_MANIFEST);
  console.log('🔄 [CACHE BUST] __precacheManifest:', self.__precacheManifest);
}

// Cache strategy for static assets with proper versioning
// Workbox v4 API: use Plugin instead of CacheableResponsePlugin/ExpirationPlugin
workbox.routing.registerRoute(
  ({ request }) => request.destination === 'script' || request.destination === 'style',
  new workbox.strategies.CacheFirst({
    cacheName: 'static-resources',
    plugins: [
      new workbox.cacheableResponse.Plugin({
        statuses: [0, 200],
      }),
      new workbox.expiration.Plugin({
        maxEntries: 50,
        maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
      }),
    ],
  })
);

// Network-first strategy for API calls
workbox.routing.registerRoute(
  ({ url }) => url.pathname.startsWith('/api/'),
  new workbox.strategies.NetworkFirst({
    cacheName: 'api-cache',
    plugins: [
      new workbox.cacheableResponse.Plugin({
        statuses: [0, 200],
      }),
      new workbox.expiration.Plugin({
        maxEntries: 50,
        maxAgeSeconds: 5 * 60, // 5 minutes
      }),
    ],
  })
);

// Clear old caches on activation
const CACHE_BUST_LOG_PREFIX = '🔄 [CACHE BUST]';

self.addEventListener('install', (event) => {
  console.log(`${CACHE_BUST_LOG_PREFIX} 🔨 NEW SERVICE WORKER INSTALLING...`);
  const manifest = self.__WB_MANIFEST || self.__precacheManifest;
  console.log(`${CACHE_BUST_LOG_PREFIX} Pre-caching assets from manifest:`, manifest?.length || 0, 'files');
});

self.addEventListener('activate', async (event) => {
  console.log(`${CACHE_BUST_LOG_PREFIX} ⚡ SERVICE WORKER ACTIVATING - Checking version...`);
  
  event.waitUntil(
    (async () => {
      try {
        // Fetch current version file
        const versionResponse = await fetch('/version.json?t=' + Date.now(), { cache: 'no-store' });
        if (!versionResponse.ok) {
          console.warn(`${CACHE_BUST_LOG_PREFIX} ⚠️ Could not fetch version.json`);
          await self.clients.claim();
          return;
        }
        
        const { version: newVersion } = await versionResponse.json();
        
        // Get stored version from cache
        const versionCache = await caches.open('version-cache');
        const cachedVersionResponse = await versionCache.match('/version.json');
        const oldVersion = cachedVersionResponse 
          ? (await cachedVersionResponse.json()).version 
          : null;
        
        // If version changed, CLEAR EVERYTHING
        if (oldVersion && oldVersion !== newVersion) {
          console.log(`${CACHE_BUST_LOG_PREFIX} 🔄 VERSION CHANGED! Old: ${oldVersion}, New: ${newVersion}`);
          console.log(`${CACHE_BUST_LOG_PREFIX} 🗑️ Clearing ALL caches...`);
          
          // Delete ALL caches
          const cacheNames = await caches.keys();
          await Promise.all(cacheNames.map(name => caches.delete(name)));
          
          console.log(`${CACHE_BUST_LOG_PREFIX} ✅ All caches cleared!`);
          
          // Reload all clients
          const clients = await self.clients.matchAll({ includeUncontrolled: true });
          clients.forEach(client => {
            client.postMessage({ type: 'FORCE_RELOAD' });
            setTimeout(() => client.navigate(client.url), 100);
          });
        } else {
          console.log(`${CACHE_BUST_LOG_PREFIX} ✅ Version unchanged (${newVersion}), keeping caches`);
          
          // Clean up old caches but keep current ones
          const cacheNames = await caches.keys();
          const precachePattern = /^workbox-precache-v2-/;
          const validCaches = ['version-cache', 'static-resources', 'api-cache'];
          
          const cachesToDelete = cacheNames.filter(name => 
            !precachePattern.test(name) && !validCaches.includes(name)
          );
          
          if (cachesToDelete.length > 0) {
            await Promise.all(cachesToDelete.map(name => caches.delete(name)));
            console.log(`${CACHE_BUST_LOG_PREFIX} 🗑️ Deleted ${cachesToDelete.length} old cache(s)`);
          }
        }
        
        // Store new version
        await versionCache.put('/version.json', new Response(JSON.stringify({ version: newVersion })));
        
      } catch (error) {
        console.error(`${CACHE_BUST_LOG_PREFIX} ❌ Version check failed:`, error);
      }
      
      // Claim clients
      await self.clients.claim();
      console.log(`${CACHE_BUST_LOG_PREFIX} 👥 Service worker active`);
    })()
  );
});

// Listen for messages from main thread
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// If you have other routes with specific strategies, you can add them here
// For example, you can keep the cache-first strategy for images if desired
// workbox.routing.registerRoute(
//   ({request}) => request.destination === 'image',
//   new workbox.strategies.CacheFirst({
//     cacheName: 'images-cache',
//     plugins: [
//       new workbox.cacheableResponse.CacheableResponsePlugin({
//         statuses: [0, 200],
//       }),
//       new workbox.expiration.ExpirationPlugin({
//         maxEntries: 50,
//         maxAgeSeconds: 30 * 24 * 60 * 60, // 30 Days
//       }),
//     ],
//   })
// );
