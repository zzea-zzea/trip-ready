/* 준비앱 — 서비스 워커
   앱 셸을 처음에 받아 두고, 인터넷이 없어도 다시 열린다.
   새 버전을 배포하면 캐시 이름이 바뀌어 예전 캐시는 activate 에서 지운다. */

var VERSION = 'v4.0.1';
var CACHE = 'trip-ready-' + VERSION;
var SHELL = [
  './',
  './index.html',
  './style.css',
  './data.js',
  './app.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      return Promise.all(SHELL.map(function(u){
        return c.add(new Request(u, {cache:'reload'})).catch(function(){ /* 없는 파일은 넘어간다 */ });
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener('message', function(e){
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try{ url = new URL(req.url); }catch(err){ return; }
  if (url.origin !== self.location.origin) return;

  /* 화면 이동: 네트워크 먼저, 실패하면 캐시에 있는 index.html */
  if (req.mode === 'navigate'){
    e.respondWith(
      fetch(req).then(function(res){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put('./index.html', copy); }).catch(function(){});
        return res;
      }).catch(function(){
        return caches.open(CACHE).then(function(c){
          return c.match('./index.html').then(function(hit){
            return hit || c.match('./') || new Response('오프라인 상태예요.', {status:503, headers:{'Content-Type':'text/plain; charset=utf-8'}});
          });
        });
      })
    );
    return;
  }

  /* 파일: 캐시 먼저, 없으면 네트워크 */
  e.respondWith(
    caches.open(CACHE).then(function(c){
      return c.match(req, {ignoreSearch:true}).then(function(hit){
        if (hit) return hit;
        return fetch(req).then(function(res){
          if (res && res.ok && res.type === 'basic'){
            var copy = res.clone();
            c.put(req, copy).catch(function(){});
          }
          return res;
        }).catch(function(){
          return new Response('', {status:504, statusText:'오프라인'});
        });
      });
    })
  );
});
