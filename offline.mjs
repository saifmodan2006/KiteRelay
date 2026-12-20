import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const dist = process.argv[2] || "dist";
const demoRoutes =
  dist === "dist-catalyst" ? ["/", "/compare", "/simulation", "/replay"] : [];
const paths = [
  "/",
  "/kite.svg",
  "/scenarios.json",
  "/manifest.webmanifest",
  "/ahmedabad.geojson",
  ...readdirSync(`${dist}/assets`).map((x) => "/assets/" + x),
];
const fallback = paths.find((f) => f.includes("uttarayan-mobile-"));
const desktop = paths.find((f) => f.includes("uttarayan-") && f !== fallback);
const essentials = paths.filter(
  (f) =>
    f !== desktop &&
    !f.endsWith(".woff") &&
    (!f.includes("/inter-") || f.includes("inter-latin-wght")),
);
const version = createHash("sha256")
  .update(JSON.stringify(paths))
  .update(readFileSync(`${dist}/index.html`))
  .update(readFileSync(`${dist}/scenarios.json`))
  .update(readFileSync(`${dist}/ahmedabad.geojson`))
  .digest("hex")
  .slice(0, 12);
writeFileSync(
  `${dist}/sw.js`,
  `
const cacheName='kite-${version}', files=${JSON.stringify(paths)};
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(${JSON.stringify(essentials)}))${demoRoutes.length ? ".then(()=>self.skipWaiting())" : ""}))
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kite-')&&k!==cacheName).map(k=>caches.delete(k))))])))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.mode==='navigate'&&u.origin===location.origin&&${JSON.stringify(demoRoutes)}.includes(u.pathname)){
 e.respondWith(fetch(e.request).catch(()=>caches.open(cacheName).then(c=>c.match('/'))))
 return
 }
 if(e.request.method==='GET'&&u.origin===location.origin&&files.includes(u.pathname)){
 if(u.pathname===${JSON.stringify(desktop)}){
 e.respondWith(fetch(e.request).catch(()=>caches.match(${JSON.stringify(fallback)})))
 return
 }
 e.respondWith(caches.open(cacheName).then(c=>c.match(u.pathname)).then(hit=>hit||fetch(e.request)))
 }
})`,
);
