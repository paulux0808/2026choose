/* 선택과목 — 인터넷이 끊겨도 앱이 열리게 한다.
   자료(구글 시트)는 여기서 다루지 않는다. 마지막으로 받은 자료는 앱이 localStorage 에 따로 둔다.

   - 화면(index.html 등 이 폴더의 파일): 늘 네트워크가 먼저다. 새로 올린 판이 바로 보여야 한다.
     네트워크가 안 되거나 WAIT_MS 안에 답이 없을 때만 지난번에 받아 둔 것을 쓴다.
   - 글꼴(버전이 주소에 박힌 jsdelivr 의 Pretendard): 바뀔 일이 없으니 받아 둔 것이 먼저다.
   - 그 밖의 요청(docs.google.com 포함)에는 손대지 않는다.

   걷어내려면 이 파일을 지우지 말고, 내용을
     self.addEventListener("activate", e => e.waitUntil(self.registration.unregister()));
   한 줄로 바꿔 올린다. 지우기만 하면 이미 깔린 것이 그대로 남는다. */
const PAGE = "sk-page-v1", FONT = "sk-font-v1.3.9";   /* 글꼴 버전을 바꾸면 이 이름도 바꿔야 옛것이 지워진다 */
const WAIT_MS = 4000;
const HOME = new URL("./", self.location).href;
const FILES = ["./", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png"];

self.addEventListener("install", ev => {
  ev.waitUntil((async () => {
    const c = await caches.open(PAGE);
    await c.addAll(FILES.map(f => new Request(f, { cache:"reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", ev => {
  ev.waitUntil((async () => {
    for(const k of await caches.keys()) if(k.startsWith("sk-") && ![PAGE, FONT].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", ev => {
  const req = ev.request, url = new URL(req.url);
  if(req.method !== "GET") return;
  if(url.origin === self.location.origin && url.href.startsWith(HOME)) ev.respondWith(page(ev, url));
  else if(url.hostname === "cdn.jsdelivr.net" && /\/pretendard@v?\d+\.\d+\.\d+\//.test(url.pathname)) ev.respondWith(font(req));
});

/* './' 와 'index.html' 은 같은 화면이다. ?뒤에 붙은 것은 같은 파일로 친다. */
function keyOf(url){
  const u = url.origin + url.pathname;
  return u === HOME + "index.html" ? HOME : u;
}

async function page(ev, url){
  const cache = await caches.open(PAGE), key = keyOf(url);
  /* no-cache: 브라우저가 들고 있는 것(GitHub Pages 는 10분)을 믿지 않고 바뀌었는지 꼭 물어본다 */
  const net = fetch(ev.request, { cache:"no-cache" }).then(async res => {
    if(res.ok && res.type === "basic" && !res.redirected) await cache.put(key, res.clone()).catch(() => {});
    return res;
  });
  /* 늦게라도 온 답은 받아 두어 다음번에 쓴다 */
  ev.waitUntil(net.catch(() => {}));

  const old = await cache.match(key);
  if(!old) return net;
  let t;
  const late = new Promise(r => { t = setTimeout(r, WAIT_MS); });
  try{
    const res = await Promise.race([net, late]);
    return res && (res.ok || res.type === "opaqueredirect") ? res : old;
  }catch{ return old; }
  finally{ clearTimeout(t); }
}

async function font(req){
  const cache = await caches.open(FONT);
  const old = await cache.match(req.url);
  if(old) return old;
  /* <link> 로 부른 스타일시트는 속을 볼 수 없는 응답이 되어 저장 공간을 크게 잡아먹는다. cors 로 다시 부른다. */
  const res = await fetch(req.url, { mode:"cors", credentials:"omit" });
  if(res.ok) await cache.put(req.url, res.clone()).catch(() => {});
  return res;
}
