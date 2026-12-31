import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { filmBul, topla, Yazici } from "../sunucu/dosyalar.mjs";
import { dinle, PORTLAR, sunucuKur } from "../sunucu/sunucu.mjs";
import { kodla } from "../web/cekirdek/kodlama.js";

const KOK = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const klasorler = [];
const klasor = () => { const k = mkdtempSync(join(tmpdir(), "altyazi-")); klasorler.push(k); return k; };
after(() => klasorler.forEach((k) => rmSync(k, { recursive: true, force: true })));

const SRT = "1\r\n00:00:05,000 --> 00:00:07,000\r\nÞimdi ýþýk var\r\n\r\n2\r\n00:00:06,500 --> 00:00:09,000\r\nEvet\r\n";
const yaz = (yol, icerik = SRT) => { writeFileSync(yol, icerik); return yol; };

async function ac(yollar) {
  const { altyazilar, filmler } = topla(yollar);
  const { sunucu, anahtar } = sunucuKur({ altyazilar, filmler });
  const port = await dinle(sunucu, [0]);
  const iste = (yol, { basliklar = {}, yontem = "GET", govde, anahtarli = true } = {}) => new Promise((tamam, hata) => {
    const i = request({ host: "127.0.0.1", port, path: yol, method: yontem, headers: { ...(anahtarli ? { "x-anahtar": anahtar } : {}), ...basliklar } }, (y) => {
      const p = [];
      y.on("data", (x) => p.push(x)).on("end", () => tamam({ kod: y.statusCode, baslik: y.headers, govde: Buffer.concat(p) }));
    });
    i.on("error", hata);
    i.end(govde);
  });
  return { iste, sunucu, anahtar };
}

test("altyazı filmini adından ya da bölümünden bulur", () => {
  const f = ["C:/f/Dizi.S01E01.mkv", "C:/f/Dizi.S01E02.mkv", "C:/f/Film Adı (2019).mp4"];
  assert.equal(filmBul("C:/f/dizi_1x02_tr.srt", f), f[1]);
  assert.equal(filmBul("C:/f/film.adı.2019.tr.srt", f), f[2]);
  assert.equal(filmBul("C:/f/baska.srt", f), null, "emin değilse tahmin etmez");
  assert.equal(filmBul("C:/f/baska.srt", ["C:/f/tek.mp4"]), "C:/f/tek.mp4");
});
test("klasör verilince altyazılar toplanır, kendi çıktımız ve node_modules atlanır", () => {
  const k = klasor();
  mkdirSync(join(k, "Altyazılar")); mkdirSync(join(k, "node_modules"));
  yaz(join(k, "Bölüm 10.srt")); yaz(join(k, "Bölüm 2.srt")); yaz(join(k, "Bölüm 2.duzeltilmis.srt")); yaz(join(k, "Altyazılar", "x.ass")); yaz(join(k, "node_modules", "y.srt")); yaz(join(k, "resim.png"));
  const t = topla([k]);
  assert.deepEqual(t.altyazilar.map((a) => a.yol.slice(k.length + 1)), ["Bölüm 2.srt", "Bölüm 10.srt", join("Altyazılar", "x.ass")]);
  assert.match(topla([join(k, "yok.srt")]).sorun[0], /Bulunamadı/);
  assert.match(topla([join(k, "resim.png")]).sorun[0], /değil/);
});
test("asıl dosyanın ve başkasının üstüne yazılmaz", () => {
  const k = klasor(), y = new Yazici(), srt = yaz(join(k, "Film.srt")), film = yaz(join(k, "Film.mp4"), "x");
  yaz(join(k, "Film.duzeltilmis.srt"), "başkasının");
  assert.match(y.yanina(srt, Buffer.from("1")).yol, /Film\.duzeltilmis-2\.srt$/);
  assert.match(y.yanina(srt, Buffer.from("2")).yol, /Film\.duzeltilmis-2\.srt$/, "kendi yazdığının üstüne yazabilir");
  const s = y.filmAdiyla(srt, film, Buffer.from("yeni"));
  assert.match(s.yedek, /Film\.srt\.yedek$/);
  assert.equal(readFileSync(s.yedek, "utf8"), SRT);
  assert.equal(y.filmAdiyla(srt, film, Buffer.from("yeni2")).yedek, null, "ikinci kayıtta yeniden yedeklenmez");
  assert.equal(readFileSync(join(k, "Film.srt"), "utf8"), "yeni2");
  assert.equal(readFileSync(join(k, "Film.duzeltilmis.srt"), "utf8"), "başkasının");
  assert.equal(new Yazici().filmAdiyla(srt, film, Buffer.from("3")).yedek.endsWith(".yedek2"), true);
});

test("sunucu listeler, okur, filmi parçalı verir, kaydeder", async () => {
  const k = klasor(), srt = yaz(join(k, "Film & Dizi.srt"));
  yaz(join(k, "Film & Dizi.mp4"), "0123456789");
  const { iste, sunucu, anahtar } = await ac([srt]);
  try {
    assert.deepEqual(JSON.parse((await iste("/api/liste")).govde), { altyazilar: [{ no: 0, ad: "Film & Dizi.srt", film: { no: 0, ad: "Film & Dizi.mp4" } }] });
    assert.equal((await iste("/api/altyazi/0")).govde.toString(), SRT);
    const p = await iste(`/film/0?anahtar=${anahtar}`, { anahtarli: false, basliklar: { range: "bytes=2-5" } });
    assert.deepEqual([p.kod, p.govde.toString(), p.baslik["content-range"]], [206, "2345", "bytes 2-5/10"]);
    assert.equal((await iste("/film/0", { basliklar: { range: "bytes=-3" } })).govde.toString(), "789");
    assert.equal((await iste("/film/0", { basliklar: { range: "bytes=50-" } })).kod, 416);
    const y = await iste("/api/kaydet/0?ad=yanina", { yontem: "POST", govde: "içerik" });
    assert.deepEqual(JSON.parse(y.govde), { ad: "Film & Dizi.duzeltilmis.srt", yedek: null });
    assert.equal((await iste("/api/kaydet/0", { yontem: "POST", govde: "" })).kod, 400);
    await iste("/api/kaydet/0?ad=film", { yontem: "POST", govde: "yeni" });
    assert.equal((await iste("/api/altyazi/0")).govde.toString(), SRT, "sayfa yenilenince yine asıl dosya gelir");
  } finally { sunucu.close(); sunucu.closeAllConnections(); }
});
test("anahtarsız, başka adresten ya da klasör dışına istek geçmez", async () => {
  const k = klasor(), { iste, sunucu } = await ac([yaz(join(k, "a.srt"))]);
  try {
    assert.equal((await iste("/api/liste", { anahtarli: false })).kod, 403);
    assert.equal((await iste("/api/kaydet/0", { yontem: "POST", govde: "x", basliklar: { "x-anahtar": "yanlis" } })).kod, 403);
    assert.equal((await iste("/", { basliklar: { host: "kotu-site.example" } })).kod, 403);
    for (const yol of ["/../package.json", "/%2e%2e/package.json", "/..%5cpackage.json", "/cekirdek/../../altyazidoktor.mjs", "/yok.js"]) assert.equal((await iste(yol)).kod, 404, yol);
    assert.equal((await iste("/api/altyazi/7")).kod, 404);
    const s = await iste("/");
    assert.match(s.baslik["content-security-policy"], /connect-src 'self'/);
    assert.doesNotMatch(s.govde.toString(), /__ANAHTAR__/);
    assert.equal(sunucu.address().address, "127.0.0.1");
  } finally { sunucu.close(); sunucu.closeAllConnections(); }
});
test("port doluysa sıradaki denenir, aralık 8000-8019", async () => {
  assert.deepEqual([PORTLAR[0], PORTLAR.at(-1)], [8000, 8019]);
  const a = sunucuKur().sunucu, b = sunucuKur().sunucu;
  const p = await dinle(a, [0]);
  await assert.rejects(dinle(b, [p]), /dolu/);
  a.close();
});

/* ---- Komut ---- */
const komut = (...arg) => spawnSync(process.execPath, [join(KOK, "altyazidoktor.mjs"), ...arg], { encoding: "utf8", input: "" });
test("--hizli düzeltilmişi yanına yazar, asıla dokunmaz", () => {
  const k = klasor(), yol = yaz(join(k, "Bölüm 1.srt"), kodla(SRT.replace("Þimdi ýþýk", "Şimdi ışık"), "windows-1254").bayt);
  const c = komut("--hizli", yol, "--kaydir", "-2,4");
  assert.equal(c.status, 0, c.stdout + c.stderr);
  assert.match(c.stdout, /1 üst üste binme/);
  assert.match(readFileSync(join(k, "Bölüm 1.duzeltilmis.srt"), "utf8"), /^\uFEFF1\r\n00:00:02,600 --> 00:00:04,060\r\nŞimdi ışık var\r\n/);
  assert.equal(readdirSync(k).length, 2);
});
test("--hizli yanlış kullanımda ne yapılacağını söyler", () => {
  const k = klasor(), bozuk = yaz(join(k, "bozuk.srt"), "alışveriş listesi");
  assert.match(komut("--hizli").stdout, /üstüne bırak/);
  assert.equal(komut("--hizli", bozuk).status, 1);
  assert.match(komut("--hizli", bozuk).stdout, /zamanı bulamadım/);
  assert.match(komut("--hizli", bozuk, "--kaydir", "çok").stdout, /saniye değeri değil/);
  assert.deepEqual(readdirSync(k), ["bozuk.srt"]);
});

/* ---- .bat: dosya üstüne bırakılınca Gezgin'in verdiği komut satırıyla ---- */
const birak = (bat, ...yollar) => {
  const tam = join(KOK, bat);
  const satir = `""${tam}" ${yollar.map((y) => (y.includes(" ") ? `"${y}"` : y)).join(" ")}"`;
  return spawnSync("cmd.exe", ["/d", "/c", satir], { encoding: "utf8", input: "", windowsVerbatimArguments: true, env: { ...process.env, ALTYAZI_SESSIZ: "1", ALTYAZI_EK: "--kaydir 0" } });
};
test("hizli-duzelt.bat üstüne bırakılan dosyayı düzeltir (boşluk, &, !, %, parantez, Türkçe harf)", { skip: process.platform !== "win32" }, () => {
  for (const ad of ["düz.srt", "İki Kelime ığüşöç.srt", "Film&Dizi.srt", "Film & Dizi.srt", "Vay!be.srt", "yüzde%50%TEMP%.srt", "a(1)b.srt", "x&y (2)!.srt"]) {
    const k = klasor(), c = birak("hizli-duzelt.bat", yaz(join(k, ad)));
    assert.ok(existsSync(join(k, ad.replace(/\.srt$/, ".duzeltilmis.srt"))), `${ad}\n${c.stdout}${c.stderr}`);
  }
});
test("hizli-duzelt.bat birden çok dosyayı ve klasörü alır", { skip: process.platform !== "win32" }, () => {
  const k = klasor(), l = klasor(), a = yaz(join(k, "a&1.srt")), b = yaz(join(k, "b 2.srt"));
  yaz(join(l, "c.srt"));
  birak("hizli-duzelt.bat", a, b, l);
  assert.deepEqual([readdirSync(k).length, readdirSync(l).length], [4, 2]);
});
