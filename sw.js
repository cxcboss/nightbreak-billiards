'use strict';
// 仅处理这个游戏的固定文件，不缓存对局、邀请、WebSocket 消息或其他站点。
const revision='1a74f80bc4678fe7';
const scope=self.registration.scope;
const prefix='nightbreak-static-'+new URL(scope).pathname+'-';
const cacheId=prefix+revision;
const local=name=>new URL(name,scope).href;
const entry=local('./?v=6'),pack=local('sounds/pack-v5.bin'),icon=local('icon.svg');
const resources=new Set([entry,pack,icon,local('art/lobby-wide.webp'),local('art/lobby-narrow.webp')]);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheId);
    // 第一次安装尽量复用本次页面来自 HTTP 缓存的响应。更新时重新验证文件。
    const mode=self.registration.active?'reload':'force-cache';
    await Promise.all([...resources].map(async href=>{
      const res=await fetch(href,{cache:mode});
      if(!res.ok||res.redirected)throw Error('Asset unavailable');
      if(href===entry&&!((await res.clone().text()).includes('data-build="'+revision+'"')))throw Error('Different build');
      await cache.put(href,res);
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheId)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||r.headers.has('range'))return;
  const key=r.mode==='navigate'&&(r.url===scope||r.url===local('./?v=5')||r.url===local('./?v=5.1'))?entry:r.url;
  if(!resources.has(key))return;
  e.respondWith((async()=>{
    let hit;
    try{hit=await (await caches.open(cacheId)).match(key)}catch{}
    if(hit&&r.cache!=='reload')return hit;
    try{return await fetch(r)}catch(err){if(hit)return hit;throw err}
  })());
});
