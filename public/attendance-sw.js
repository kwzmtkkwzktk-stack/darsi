const CACHE_NAME = "darsi-attendance-v1";
const APP_SHELL = ["/attendance.html", "/attendance.webmanifest"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("darsi-attendance-") && k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/attendance.html" || url.pathname === "/attendance.webmanifest") {
    event.respondWith(fetch(req).then(res => { if (res.ok) caches.open(CACHE_NAME).then(c => c.put(req, res.clone())); return res; }).catch(() => caches.match(req).then(cached => cached || caches.match("/attendance.html"))));
  }
});
function openDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open("darsi-attendance-offline",1);r.onupgradeneeded=()=>r.result.createObjectStore("queue",{keyPath:"id",autoIncrement:true});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function syncQueue(){const db=await openDb();const items=await new Promise((resolve,reject)=>{const r=db.transaction("queue","readonly").objectStore("queue").getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});for(const item of items){try{const response=await fetch("/api/study/attendance/checkin",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(item.payload)});if(response.ok||response.status===409){await new Promise((resolve,reject)=>{const tx=db.transaction("queue","readwrite");tx.objectStore("queue").delete(item.id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}}catch(e){throw e;}}db.close();}
self.addEventListener("sync",event=>{if(event.tag==="darsi-attendance-sync")event.waitUntil(syncQueue());});
