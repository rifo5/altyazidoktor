import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { kodla } from "../web/cekirdek/kodlama.js";
import { zipOku, zipYaz } from "../web/cekirdek/zip.js";
import { bildirim, indir, kapat, klasor, metin, sayfaAc, srt, ver, yeniler } from "./yardim.mjs";

after(kapat);
const IKI = srt(["00:00:01,000", "00:00:03,000", "Şimdi ışığı söndür."], ["00:00:04,000", "00:00:06,000", "İyi geceler, çocuk."]);
const eski = kodla(IKI, "windows-1254").bayt;
const bozuk = new TextDecoder("windows-1252").decode(eski);

test("harfleri bozuk dosya düzelmiş iner, istenirse eski televizyon kodlamasıyla", async () => {
  const { s, sorunlar } = await sayfaAc();
  await ver(s, ["Vapur.tr.srt", bozuk]);
  let d = await indir(s, "#indir");
  assert.equal(d.ad, "Vapur.tr.duzeltilmis.srt");
  assert.deepEqual(Buffer.from(d.bayt), Buffer.from(kodla(IKI).bayt));
  await s.selectOption("#ciktiKodlama", "windows-1254");
  d = await indir(s, "#indir");
  assert.deepEqual(Buffer.from(d.bayt), Buffer.from(eski));
  await s.selectOption("#ciktiTur", ".vtt");
  d = await indir(s, "#indir");
  assert.match(new TextDecoder().decode(d.bayt), /^WEBVTT\n\n00:00:01\.000 --> /);
  assert.deepEqual(sorunlar, []);
});

test("yanlış kodlama elle değişir", async () => {
  const { s } = await sayfaAc();
  const rusca = "Привет, капитан.";
  await ver(s, ["rus.srt", Uint8Array.from(srt(["00:00:01,000", "00:00:03,000", rusca]), (h) => { const k = h.codePointAt(0); return k < 128 ? k : k - 0x350; })]);
  assert.notEqual((await yeniler(s))[0], rusca);
  await s.selectOption("#kodlama", "windows-1251");
  assert.equal((await yeniler(s))[0], rusca);
});

test("açılamayan dosyalar nedenini söyler, sayfa bozulmaz", async () => {
  const { s, sorunlar } = await sayfaAc();
  for (const [ad, icerik, beklenen] of [
    ["liste.txt", "ekmek, süt", /zamanı bulamadım/], ["bos.srt", "", /dosya boş/], ["a.rar", "Rar!\x1a\x07", /RAR/],
    ["yarim.zip", "PK\x03\x04abc", /yarım/], ["film.mp4", "x", /Önce altyazıyı aç/],
  ]) {
    await s.evaluate(() => { document.querySelector("#bildirim span").textContent = ""; });
    await ver(s, [ad, icerik]);
    await s.waitForFunction(() => document.querySelector("#bildirim span").textContent);
    assert.match(await bildirim(s), beklenen, ad);
  }
  assert.ok(await s.isVisible("#ornekle"));
  await ver(s, ["iyi.srt", IKI], ["film.mp4", "bu bir film değil"]);
  await s.waitForSelector("#filmUyari:not([hidden])");
  assert.match(await metin(s, "#filmUyari"), /açamadı/);
  assert.equal((await yeniler(s)).length, 2);
  assert.deepEqual(sorunlar.filter((x) => !/media|ERR_|decode/i.test(x)), []);
});

test("ZIP içindeki sezon açılır, sekmeler kapanır, hepsi ZIP iner; örnek karışmaz", async () => {
  const { s, sorunlar } = await sayfaAc();
  await s.click("#ornekle");
  await ver(s, ["sezon.zip", zipYaz([{ ad: "Dizi S01E01.srt", bayt: eski }, { ad: "Dizi S01E02.srt", bayt: eski }, { ad: "oku beni.txt", bayt: new Uint8Array(3) }])]);
  await s.waitForSelector(".kaset");
  assert.deepEqual(await s.$$eval(".kaset-ad", (k) => k.map((x) => x.textContent)), ["Dizi S01E01.srt", "Dizi S01E02.srt"]);
  await s.click(".kaset-ad >> nth=1");
  await s.click("[data-kay='1000']");
  const d = await indir(s, "#zipIndir");
  const ic = await zipOku(d.bayt, () => true);
  assert.deepEqual(ic.map((x) => x.ad), ["Dizi S01E01.duzeltilmis.srt", "Dizi S01E02.duzeltilmis.srt"]);
  assert.match(new TextDecoder().decode(ic[1].bayt), /00:00:02,000 --> 00:00:04,000/);
  await s.click("[data-kay='1000']"); // kaydedilmemiş değişiklik
  s.once("dialog", (p) => p.dismiss());
  await s.click(".kaset .simge >> nth=1");
  assert.equal(await s.locator(".kaset").count(), 2);
  s.once("dialog", (p) => p.accept());
  await s.click(".kaset .simge >> nth=1");
  assert.ok(await s.isHidden("#kasetler"));
  assert.deepEqual(sorunlar, []);
});

test("klasörden açılan dosya yanına ya da filmin adıyla kaydedilir", async () => {
  const k = klasor({ "Vapur (2026).tr.srt": eski, "Vapur (2026).mp4": "film değil", "Vapur (2026).srt": "eskiden kalan" });
  const { s } = await sayfaAc({ yollar: [join(k, "Vapur (2026).tr.srt")] });
  await s.click("[data-kay='-100']");
  await s.click("#yaninaKaydet");
  await s.waitForSelector(".bildirim.acik");
  assert.equal(await bildirim(s), "Vapur (2026).tr.duzeltilmis.srt yazıldı.");
  assert.match(readFileSync(join(k, "Vapur (2026).tr.duzeltilmis.srt"), "utf8"), /00:00:00,900 --> 00:00:02,900\r\nŞimdi ışığı söndür\./);
  assert.deepEqual(Buffer.from(readFileSync(join(k, "Vapur (2026).tr.srt"))), Buffer.from(eski), "asıl dosya aynı");
  if (await s.isVisible("#filmAdiKutu")) {
    await s.check("#filmAdi");
    await s.click("#yaninaKaydet");
    await s.waitForFunction(() => /yedek/.test(document.querySelector("#bildirim span").textContent));
    assert.equal(readFileSync(join(k, "Vapur (2026).srt.yedek"), "utf8"), "eskiden kalan");
    assert.ok(existsSync(join(k, "Vapur (2026).srt")));
  } else assert.fail("film adı seçeneği görünmüyor");
});

for (const [ad, ayar] of Object.entries({
  "telefon, koyu": { viewport: { width: 360, height: 740 }, colorScheme: "dark", isMobile: true, hasTouch: true },
  "telefon, açık": { viewport: { width: 390, height: 844 }, colorScheme: "light", isMobile: true, hasTouch: true },
  "tablet, koyu": { viewport: { width: 820, height: 1180 }, colorScheme: "dark", hasTouch: true },
  "masaüstü, koyu": { colorScheme: "dark" },
})) {
  test(`${ad}: yana taşma yok, yazılar okunuyor, düğmeler basılacak boyda`, async () => {
    const { s, sorunlar } = await sayfaAc(ayar);
    const denetle = async (yer) => {
      const r = await s.evaluate(() => {
        const isik = (r) => { const [a, b, c] = r.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a + 0.7152 * b + 0.0722 * c; };
        const renk = (m) => (m.match(/[\d.]+/g) ?? []).map(Number);
        const zemin = (e) => { for (; e; e = e.parentElement) { const st = getComputedStyle(e), z = renk(st.backgroundColor); if (st.backgroundImage !== "none") return null; if (z.length === 3 || z[3] === 1) return z; } return [255, 255, 255]; };
        const soluk = [], kucuk = [];
        for (const e of document.querySelectorAll("body *")) {
          if (!e.checkVisibility() || e.closest(".yazi, .giris, .filmsiz, .bildirim, svg, :disabled")) continue;
          const yazi = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          if (yazi) { const z = zemin(e); if (z) { const a = isik(renk(getComputedStyle(e).color)), b = isik(z), o = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (o < 4.5) soluk.push(`${e.className || e.tagName} "${e.textContent.trim().slice(0, 20)}" ${o.toFixed(2)}`); } }
          if (e.matches("button:not(.baglanti, .git)")) { const k = e.getBoundingClientRect(); if (k.height < 35 || k.width < 35) kucuk.push(`${e.id || e.className} ${k.width}x${k.height}`); }
        }
        return { tasma: document.documentElement.scrollWidth - innerWidth, soluk: [...new Set(soluk)], kucuk };
      });
      assert.deepEqual(r, { tasma: 0, soluk: [], kucuk: [] }, yer);
    };
    await denetle("giriş");
    await s.click("#ornekle");
    await s.waitForFunction(() => !document.querySelector(".aciliyor"));
    await s.locator("[data-is=duzenle]").nth(2).click();
    await denetle("atölye");
    await s.keyboard.press("Escape");
    await s.click("#noktaAc");
    await denetle("nokta penceresi");
    assert.deepEqual(sorunlar, []);
  });
}

test("dosya sayfaya sürüklenip bırakılır, klavye çalışır", async () => {
  const { s, sorunlar } = await sayfaAc();
  const tasi = await s.evaluateHandle((m) => { const t = new DataTransfer(); t.items.add(new File([m], "Vapur.srt")); return t; }, IKI);
  await s.dispatchEvent("body", "dragenter", { dataTransfer: tasi });
  assert.ok(await s.isVisible("#birak"));
  await s.dispatchEvent("body", "drop", { dataTransfer: tasi });
  await s.waitForSelector("#satirlar > li");
  assert.ok(await s.isHidden("#birak"));
  await s.evaluate(() => document.activeElement.blur());
  await s.keyboard.press("Shift+ArrowLeft"); await s.keyboard.press("Shift+ArrowLeft"); await s.keyboard.press("Shift+ArrowRight");
  assert.equal(await s.inputValue("#kayma"), "−0,1");
  await s.keyboard.press("ArrowRight");
  assert.equal(await metin(s, "#sayac"), "00:05,0");
  await s.keyboard.press("Space");
  assert.equal(await s.getAttribute("#oynat", "aria-label"), "Durdur");
  await s.keyboard.press("Space");
  assert.equal(await s.getAttribute("#oynat", "aria-label"), "Oynat");
  assert.deepEqual(sorunlar, []);
});
