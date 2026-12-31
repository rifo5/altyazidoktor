// Dosyanın baytlarını yazıya, yazıyı bayta çevirir.
// Türkçe altyazılarda dert hep aynı: dosya Windows-1254 ile yazılmış, oynatıcı başka sanıyor.

export const KODLAMALAR = [
  ["utf-8", "UTF-8"],
  ["windows-1254", "Türkçe (Windows-1254)"],
  ["windows-1252", "Batı Avrupa (Windows-1252)"],
  ["windows-1250", "Orta Avrupa (Windows-1250)"],
  ["windows-1251", "Kiril (Windows-1251)"],
  ["windows-1253", "Yunanca (Windows-1253)"],
  ["windows-1256", "Arapça (Windows-1256)"],
  ["utf-16le", "UTF-16 LE"],
  ["utf-16be", "UTF-16 BE"],
];

const coz = (bayt, kodlama, kati = false) => new TextDecoder(kodlama, { fatal: kati }).decode(bayt);

function utf8mi(bayt) {
  try { coz(bayt, "utf-8", true); return true; } catch { return false; }
}

/** BOM'suz UTF-16: Latin harflerde her iki bayttan biri sıfırdır. */
function utf16mi(bayt) {
  const n = Math.min(bayt.length, 2000) & ~1;
  if (n < 8) return null;
  let cift = 0, tek = 0;
  for (let i = 0; i < n; i += 2) { if (!bayt[i]) cift++; if (!bayt[i + 1]) tek++; }
  if (tek > n * 0.3 && cift < n * 0.05) return "utf-16le";
  if (cift > n * 0.3 && tek < n * 0.05) return "utf-16be";
  return null;
}

/** Satır satır okur: bir kısmı UTF-8, bir kısmı Windows-1254 olan yamalı dosyalar için. */
function karisikOku(bayt) {
  const parca = [];
  let utf = 0, eski = 0, bas = 0;
  for (let i = 0; i <= bayt.length; i++) {
    if (i < bayt.length && bayt[i] !== 10) continue;
    const satir = bayt.subarray(bas, Math.min(i + 1, bayt.length));
    bas = i + 1;
    if (!satir.some((b) => b > 127)) { parca.push(coz(satir, "utf-8")); continue; }
    if (utf8mi(satir)) { utf++; parca.push(coz(satir, "utf-8")); } else { eski++; parca.push(coz(satir, "windows-1254")); }
  }
  return { metin: parca.join(""), utf, eski };
}

/**
 * Baytları yazıya çevirir. kodlama verilmezse kendisi bulur.
 * Dönen: { metin, kodlama, karisik }
 */
export function oku(bayt, kodlama = null) {
  const temiz = (metin) => metin.replace(/^\uFEFF/, "");
  if (kodlama) return { metin: temiz(coz(bayt, kodlama)), kodlama, karisik: false };

  if (bayt[0] === 0xff && bayt[1] === 0xfe) return { metin: temiz(coz(bayt, "utf-16le")), kodlama: "utf-16le", karisik: false };
  if (bayt[0] === 0xfe && bayt[1] === 0xff) return { metin: temiz(coz(bayt, "utf-16be")), kodlama: "utf-16be", karisik: false };
  const genis = utf16mi(bayt);
  if (genis) return { metin: temiz(coz(bayt, genis)), kodlama: genis, karisik: false };

  if (utf8mi(bayt)) return { metin: temiz(coz(bayt, "utf-8")), kodlama: "utf-8", karisik: false };
  const yamali = karisikOku(bayt);
  if (yamali.utf > 0) return { metin: temiz(yamali.metin), kodlama: yamali.utf >= yamali.eski ? "utf-8" : "windows-1254", karisik: true };
  return { metin: temiz(yamali.metin), kodlama: "windows-1254", karisik: false };
}

let tablo1254 = null;
function tablo() {
  if (tablo1254) return tablo1254;
  tablo1254 = new Map();
  const harfler = coz(Uint8Array.from({ length: 128 }, (_, i) => i + 128), "windows-1254");
  [...harfler].forEach((h, i) => { if (h.codePointAt(0) > 0x9f) tablo1254.set(h, i + 128); });
  return tablo1254;
}

/** Yazıyı bayta çevirir. Windows-1254'te karşılığı olmayanları "eksik" listesinde söyler. */
export function kodla(metin, kodlama = "utf-8") {
  if (kodlama === "utf-8") {
    const govde = new TextEncoder().encode(metin);
    const bayt = new Uint8Array(govde.length + 3);
    bayt.set([0xef, 0xbb, 0xbf]); // BOM olmazsa bazı oynatıcılar dosyayı yine Windows-1254 sanıyor
    bayt.set(govde, 3);
    return { bayt, eksik: [] };
  }
  const t = tablo(), cikti = [], eksik = new Set();
  for (const harf of metin) {
    const kod = harf.codePointAt(0);
    if (kod < 128) { cikti.push(kod); continue; }
    if (t.has(harf)) { cikti.push(t.get(harf)); continue; }
    const yalin = harf.normalize("NFD")[0]; // á -> a gibi
    if (yalin.codePointAt(0) < 128) { cikti.push(yalin.codePointAt(0)); eksik.add(harf); continue; }
    cikti.push(63);
    eksik.add(harf);
  }
  return { bayt: Uint8Array.from(cikti), eksik: [...eksik] };
}
