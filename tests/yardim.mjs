import { chromium } from "playwright-core";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { topla } from "../sunucu/dosyalar.mjs";
import { dinle, sunucuKur } from "../sunucu/sunucu.mjs";

let tarayici = null;
const acilanlar = [], klasorler = [];

/** Uygulamayı boş bir portta açar, gerçek Chrome ya da Edge ile gezer. Konsol hatası ve dışarı istek "sorunlar"a yazılır. */
export async function sayfaAc({ yollar = [], ...ayar } = {}) {
  if (!tarayici) {
    for (const channel of process.env.ALTYAZI_TARAYICI?.split(",") ?? ["chrome", "msedge"]) { try { tarayici = await chromium.launch({ channel }); break; } catch { /* sıradaki */ } }
    if (!tarayici) throw new Error("Chrome ya da Edge bulunamadı");
  }
  const { sunucu } = sunucuKur(topla(yollar));
  acilanlar.push(sunucu);
  const adres = `http://127.0.0.1:${await dinle(sunucu, [0])}/`;
  const pencere = await tarayici.newContext({ locale: "tr-TR", viewport: { width: 1360, height: 900 }, ...ayar });
  const s = await pencere.newPage(), sorunlar = [];
  s.setDefaultTimeout(6000);
  s.on("pageerror", (h) => sorunlar.push(`hata: ${h.message}`));
  s.on("console", (m) => { if (["error", "warning"].includes(m.type())) sorunlar.push(`konsol: ${m.text()}`); });
  s.on("request", (i) => { if (!i.url().startsWith(adres) && !i.url().startsWith("blob:")) sorunlar.push(`istek: ${i.url()}`); });
  await s.goto(adres);
  await s.waitForSelector("body[data-hazir]");
  return { s, sorunlar, pencere, adres };
}
export async function kapat() {
  await tarayici?.close();
  for (const x of acilanlar) { x.close(); x.closeAllConnections(); }
  klasorler.forEach((k) => rmSync(k, { recursive: true, force: true }));
}
export function klasor(dosyalar) {
  const k = mkdtempSync(join(tmpdir(), "altyazi-"));
  klasorler.push(k);
  for (const [ad, icerik] of Object.entries(dosyalar)) writeFileSync(join(k, ad), icerik);
  return k;
}
export const srt = (...satir) => satir.map(([b, s, m], i) => `${i + 1}\r\n${b} --> ${s}\r\n${m}\r\n`).join("\r\n");
export const ver = (s, ...dosyalar) => s.setInputFiles("#girdi", dosyalar.map(([name, icerik]) => ({ name, mimeType: "", buffer: Buffer.from(icerik) })));
export const metin = (s, sec) => s.locator(sec).innerText();
export const yeniler = (s) => s.$$eval("#satirlar .yeni p:not(.soluk)", (p) => p.map((x) => x.innerText));
export const bildirim = (s) => s.textContent("#bildirim span");
/** İndirme düğmesine basar, inen dosyayı verir. */
export async function indir(s, dugme) {
  const [d] = await Promise.all([s.waitForEvent("download"), s.click(dugme)]);
  const parca = [];
  for await (const p of await d.createReadStream()) parca.push(p);
  return { ad: d.suggestedFilename(), bayt: new Uint8Array(Buffer.concat(parca)) };
}
