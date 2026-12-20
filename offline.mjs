import { readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const paths = [
  "/",
  "/kite.svg",
  ...readdirSync("dist/assets").map((x) => "/assets/" + x),
];
const version = createHash("sha256")
  .update(JSON.stringify(paths))
  .digest("hex")
  .slice(0, 12);
writeFileSync(
  "dist/sw.js",
  `
const cacheName='kite-${version}', files=${JSON.stringify(paths)};
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files))))
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kite-')&&k!==cacheName).map(k=>caches.delete(k))))])))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method==='GET'&&u.origin===location.origin&&files.includes(u.pathname)){
 e.respondWith(caches.open(cacheName).then(c=>c.match(u.pathname)).then(hit=>hit||fetch(e.request)))
 }
})`,
);
