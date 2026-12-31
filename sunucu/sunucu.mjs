// Yalnızca bu bilgisayardan (127.0.0.1) erişilen küçük sunucu.
// Arayüzü verir, komutla açılan dosyaları okur, filmi parça parça gönderir, düzeltilmişi yanına yazar.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { basename, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Yazici } from "./dosyalar.mjs";

const WEB = join(fileURLToPath(new URL(".", import.meta.url)), "..", "web");
const TUR = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};
const FILM_TURU = { ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/mp4", ".webm": "video/webm", ".mkv": "video/x-matroska", ".ogv": "video/ogg" };
const GUVENLIK = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store",
};
const EN_BUYUK_KAYIT = 20 * 1024 * 1024;

export const PORTLAR = Array.from({ length: 20 }, (_, i) => 8000 + i);

export function sunucuKur({ altyazilar = [], filmler = [] } = {}) {
  const anahtar = randomBytes(18).toString("base64url");
  const yazici = new Yazici();
  // Asıl dosyalar açılışta belleğe alınır: yedeğe taşınsa bile sayfa yenilenince bulunur
  const kayit = altyazilar.map((a) => ({ ...a, bayt: null }));
  const icerik = (k) => (k.bayt ??= readFileSync(k.yol));

  const yanit = (res, kod, govde, ek = {}) => { res.writeHead(kod, { ...GUVENLIK, ...ek }); res.end(govde); };
  const json = (res, kod, veri) => yanit(res, kod, JSON.stringify(veri), { "Content-Type": "application/json; charset=utf-8" });
  const anahtarDogru = (verilen) => {
    const a = Buffer.from(String(verilen ?? "")), b = Buffer.from(anahtar);
    return a.length === b.length && timingSafeEqual(a, b);
  };

  async function isle(req, res) {
    // Başka bir site, adını 127.0.0.1'e yönlendirip buraya erişemesin
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? "")) return yanit(res, 403, "Yalnızca bu bilgisayardan açılır");
    const url = new URL(req.url, "http://127.0.0.1");
    const yol = decodeURIComponent(url.pathname);

    if (yol.startsWith("/api/") || yol.startsWith("/film/")) {
      if (!anahtarDogru(req.headers["x-anahtar"] ?? url.searchParams.get("anahtar"))) return json(res, 403, { hata: "Sayfayı yenile, bağlantı eskimiş." });
      return api(req, res, yol, url);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return yanit(res, 405, "");
    if (yol === "/" || yol === "/index.html") {
      const sayfa = readFileSync(join(WEB, "index.html"), "utf8").replace("__ANAHTAR__", anahtar);
      return yanit(res, 200, sayfa, { "Content-Type": TUR[".html"] });
    }
    const dosya = normalize(join(WEB, yol));
    if (!dosya.startsWith(WEB + sep) || !TUR[extname(dosya)]) return yanit(res, 404, "Yok");
    try { return yanit(res, 200, readFileSync(dosya), { "Content-Type": TUR[extname(dosya)] }); } catch { return yanit(res, 404, "Yok"); }
  }

  async function api(req, res, yol, url) {
    if (yol === "/api/liste" && req.method === "GET") {
      return json(res, 200, {
        altyazilar: kayit.map((k, no) => ({ no, ad: basename(k.yol), film: k.film ? { no: filmler.indexOf(k.film), ad: basename(k.film) } : null })),
      });
    }
    const [, tur, sayi] = /^\/(api\/altyazi|api\/kaydet|film)\/(\d+)$/.exec(yol) ?? [];
    if (tur === "film" && filmler[sayi]) return film(req, res, filmler[sayi]);
    const k = kayit[sayi];
    if (tur === "api/altyazi" && k && req.method === "GET") return yanit(res, 200, icerik(k), { "Content-Type": "application/octet-stream" });
    if (tur === "api/kaydet" && k && req.method === "POST") {
      const parca = [];
      let boy = 0;
      for await (const p of req) {
        boy += p.length;
        if (boy > EN_BUYUK_KAYIT) return json(res, 413, { hata: "Dosya çok büyük" });
        parca.push(p);
      }
      if (!boy) return json(res, 400, { hata: "Boş dosya yazılmaz" });
      icerik(k);
      const uzanti = url.searchParams.get("uzanti") === ".vtt" ? ".vtt" : ".srt";
      try {
        const { yol: yeni, yedek } = url.searchParams.get("ad") === "film"
          ? yazici.filmAdiyla(k.yol, k.film, Buffer.concat(parca), uzanti)
          : yazici.yanina(k.yol, Buffer.concat(parca), uzanti);
        return json(res, 200, { ad: basename(yeni), yedek: yedek && basename(yedek) });
      } catch (h) {
        const neden = { EACCES: "Bu klasöre yazma iznin yok.", EPERM: "Dosya başka bir programda açık ya da klasör korumalı.", EBUSY: "Dosya başka bir programda açık.", ENOSPC: "Diskte yer kalmamış.", EROFS: "Bu disk salt okunur." }[h.code] ?? h.message;
        return json(res, 500, { hata: `Kaydedemedim. ${neden}` });
      }
    }
    return json(res, 404, { hata: "Böyle bir şey yok" });
  }

  function film(req, res, yol) {
    const { size } = statSync(yol);
    const tur = { "Content-Type": FILM_TURU[extname(yol).toLowerCase()] ?? "application/octet-stream", "Accept-Ranges": "bytes" };
    const e = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    let bas = 0, son = size - 1;
    if (e && (e[1] || e[2])) {
      if (e[1]) { bas = Number(e[1]); if (e[2]) son = Math.min(son, Number(e[2])); } else bas = Math.max(0, size - Number(e[2]));
      if (bas > son) return yanit(res, 416, "", { "Content-Range": `bytes */${size}` });
      res.writeHead(206, { ...GUVENLIK, ...tur, "Content-Length": son - bas + 1, "Content-Range": `bytes ${bas}-${son}/${size}` });
    } else res.writeHead(200, { ...GUVENLIK, ...tur, "Content-Length": size });
    if (req.method === "HEAD") return res.end();
    const akis = createReadStream(yol, { start: bas, end: son });
    akis.on("error", () => res.destroy());
    res.on("close", () => akis.destroy());
    akis.pipe(res);
  }

  const sunucu = createServer((req, res) => {
    isle(req, res).catch((h) => { if (!res.headersSent) json(res, 500, { hata: h.message }); else res.destroy(); });
  });
  return { sunucu, anahtar };
}

/** 8000-8019 arasında ilk boş portu açar, yalnızca bu bilgisayara. */
export async function dinle(sunucu, portlar = PORTLAR) {
  for (const port of portlar) {
    const oldu = await new Promise((tamam, hata) => {
      const h = (e) => { sunucu.off("listening", t); if (e.code === "EADDRINUSE" || e.code === "EACCES") tamam(false); else hata(e); };
      const t = () => { sunucu.off("error", h); tamam(true); };
      sunucu.once("error", h).once("listening", t).listen(port, "127.0.0.1");
    });
    if (oldu) return sunucu.address().port;
  }
  throw new Error("8000-8019 arasındaki bütün portlar dolu. Açık kalan eski pencereleri kapatıp yeniden dene.");
}
