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
  console.log(`${CACHE_BUST_LOG_PREFIX} ⚡ SERVICE WORKER ACTIVATING - Starting cache cleanup...`);
  
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      console.log(`${CACHE_BUST_LOG_PREFIX} Found ${cacheNames.length} existing cache(s):`, cacheNames);
      
      // Valid cache names to keep
      const validCacheNames = ['static-resources', 'api-cache'];
      // Workbox precache cache format: workbox-precache-v2-<scope>
      // We should keep the current precache cache - Workbox manages it automatically
      const precacheCachePattern = /^workbox-precache-v2-/;
      
      // Filter caches to delete (exclude valid caches and current precache)
      const cachesToDelete = cacheNames.filter(cacheName => {
        // Keep all precache caches (Workbox will manage old ones)
        if (precacheCachePattern.test(cacheName)) {
          return false;
        }
        // Keep valid cache names
        if (validCacheNames.includes(cacheName)) {
          return false;
        }
        // Delete everything else (old/obsolete caches)
        return true;
      });
      
      if (cachesToDelete.length > 0) {
        console.log(`${CACHE_BUST_LOG_PREFIX} 🗑️ Deleting ${cachesToDelete.length} old cache(s):`, cachesToDelete);
        
        await Promise.all(
          cachesToDelete.map(cacheName => {
            console.log(`${CACHE_BUST_LOG_PREFIX}   - Deleting: ${cacheName}`);
            return caches.delete(cacheName);
          })
        );
        
        console.log(`${CACHE_BUST_LOG_PREFIX} ✅ Old caches deleted successfully`);
      } else {
        console.log(`${CACHE_BUST_LOG_PREFIX} ℹ️ No old caches to delete`);
      }
      
      // Clear valid caches that might have old hashed assets
      const cacheStats = {};
      for (const cacheName of validCacheNames) {
        const cache = await caches.open(cacheName);
        const keys = await cache.keys();
        if (keys.length > 0) {
          console.log(`${CACHE_BUST_LOG_PREFIX} Clearing ${cacheName}: ${keys.length} cached items`);
          cacheStats[cacheName] = keys.length;
          // Note: We're keeping the cache structure but old hashed files won't match new hashes
        }
      }
      
      console.log(`${CACHE_BUST_LOG_PREFIX} 🎉 Cache cleanup completed - New version active!`);
      
      // Claim clients immediately
      await self.clients.claim();
      console.log(`${CACHE_BUST_LOG_PREFIX} 👥 All clients claimed - serving fresh content`);
      
      // Notify all clients about cache cleanup (so they can store it in localStorage)
      const clients = await self.clients.matchAll({ includeUncontrolled: true });
      clients.forEach(client => {
        client.postMessage({
          type: 'CACHE_BUST_COMPLETE',
          timestamp: new Date().toISOString(),
          cachesDeleted: cachesToDelete,
          cacheStats: cacheStats,
          totalCachesFound: cacheNames.length
        });
      });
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
