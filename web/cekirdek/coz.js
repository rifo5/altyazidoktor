// Altyazı dosyasını satırlara ayırır. Bozuk dosyaya karşı hoşgörülüdür ve neyi toparladığını sayar.
import { cozZaman } from "./zaman.js";

const Z = String.raw`(?:\d{1,3}\s*:\s*)?\d{1,2}\s*:\s*\d{1,2}(?:\s*[.,:]\s*\d{1,3})?`;
const OK = new RegExp(String.raw`^\s*(${Z})\s*(?:-+|–|—)\s*(?:>|&gt;)\s*(${Z})(.*)$`);
const DUZGUN = /^\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}/;

export class AltyaziHatasi extends Error {}

/** Dönen: { tur: "srt"|"vtt"|"ass", satirlar: [{ id, bas, son, metin }], duzen: {...sayılar} } */
export function coz(metin) {
  const satirlar = metin.replace(/^\uFEFF/, "").replace(/\0/g, "").split(/\r\n|\r|\n/);
  if (satirlar.some((s) => /^\s*\[(Events|Script Info)\]/i.test(s))) return cozAss(satirlar);
  const vtt = /^\s*WEBVTT/.test(satirlar[0] ?? "");
  return cozSrt(satirlar, vtt);
}

function cozSrt(satirlar, vtt) {
  const duzen = { numara: 0, zaman: 0, bosluk: 0, ters: 0, sira: 0, bos: 0 };
  const oklar = [];
  satirlar.forEach((s, i) => { const e = OK.exec(s); if (e) oklar.push([i, e]); });
  if (!oklar.length) {
    if (satirlar.some((s) => /^\{\d+\}\{\d+\}/.test(s))) throw new AltyaziHatasi("Bu bir MicroDVD (.sub) dosyası. Şimdilik yalnızca SRT, VTT ve ASS okuyabiliyorum.");
    throw new AltyaziHatasi("Bu dosyada altyazı zamanı bulamadım. İçinde 00:01:02,500 --> 00:01:04,000 gibi satırlar olmalı.");
  }

  const cikti = [];
  let beklenen = 1, bosluksuz = false;
  oklar.forEach(([yer, e], k) => {
    // Okun hemen üstündeki sayı sıra numarasıdır
    const ust = (satirlar[yer - 1] ?? "").trim();
    let numara = /^\d+$/.test(ust) ? Number(ust) : null;
    if (numara == null && ust === "") {
      const dahaUst = (satirlar[yer - 2] ?? "").trim();
      if (/^\d+$/.test(dahaUst) && Number(dahaUst) === beklenen) numara = beklenen;
    }
    if (!vtt && numara !== beklenen) duzen.numara++;
    beklenen = (numara ?? beklenen) + 1;
    if (!vtt && bosluksuz) duzen.bosluk++;

    // Metin: bir sonraki okun (ve numarasının) öncesine kadar
    let son = k + 1 < oklar.length ? oklar[k + 1][0] : satirlar.length;
    let govde = satirlar.slice(yer + 1, son);
    bosluksuz = false;
    if (vtt) {
      const bosYer = govde.findIndex((s) => !s.trim());
      if (bosYer >= 0) govde = govde.slice(0, bosYer);
    } else if (k + 1 < oklar.length) {
      const sonSatir = (govde.at(-1) ?? "").trim();
      const kirp = (n) => { govde = govde.slice(0, -n); };
      if (/^\d+$/.test(sonSatir)) { bosluksuz = govde.length > 1 && !!govde.at(-2).trim(); kirp(1); }
      else if (!sonSatir && /^\d+$/.test((govde.at(-2) ?? "").trim()) && Number(govde.at(-2)) === beklenen) kirp(2);
      else if (sonSatir) bosluksuz = true;
    }
    const yazi = govde.map((s) => s.trim()).filter(Boolean);

    let bas = cozZaman(e[1]), bit = cozZaman(e[2]);
    if (!vtt && !DUZGUN.test(satirlar[yer].trim())) duzen.zaman++;
    if (bit <= bas) { duzen.ters++; bit = null; } // süre sonradan yazının uzunluğuna göre verilir
    let govdeMetni = yazi.join("\n");
    if (vtt) govdeMetni = vttEtiketi(govdeMetni, e[3]);
    if (!yazi.length) duzen.bos++;
    cikti.push({ bas, son: bit, metin: govdeMetni });
  });
  return bitir(vtt ? "vtt" : "srt", cikti, duzen);
}

function vttEtiketi(metin, ayar) {
  const sade = metin
    .replace(/<v(?:\.[^ >]*)?\s+[^>]*>|<\/v>|<\/?(?:c|lang|ruby|rt)(?:[. ][^>]*)?>|<[\d:.]+>/g, "")
    .replace(/&lrm;|&rlm;/g, "");
  return /\bline:\s*[0-3]?\d?%?(?=\s|$)/.test(ayar) && Number(/line:\s*(\d+)/.exec(ayar)?.[1]) < 40 ? `{\\an8}${sade}` : sade;
}

function cozAss(satirlar) {
  const duzen = { numara: 0, zaman: 0, bosluk: 0, ters: 0, sira: 0, bos: 0 };
  let alanlar = ["Layer", "Start", "End", "Style", "Name", "MarginL", "MarginR", "MarginV", "Effect", "Text"], olay = false;
  const cikti = [];
  for (const s of satirlar) {
    if (/^\s*\[/.test(s)) { olay = /^\s*\[Events\]/i.test(s); continue; }
    if (!olay) continue;
    if (/^Format:/i.test(s)) { alanlar = s.slice(7).split(",").map((a) => a.trim()); continue; }
    if (!/^Dialogue:/i.test(s)) continue;
    const parca = s.slice(9).split(",");
    const deger = (ad) => parca[alanlar.indexOf(ad)]?.trim() ?? "";
    const ham = parca.slice(alanlar.length - 1).join(",");
    if (/\{[^}]*\\p[1-9]/.test(ham)) continue; // çizim komutu, yazı değil
    const bas = cozZaman(deger("Start")), bit = cozZaman(deger("End"));
    if (bas == null || bit == null) continue;
    const ust = /\\an[789]/.test(ham) ? "{\\an8}" : "";
    const metin = ham.replace(/\{\\i1\}/g, "<i>").replace(/\{\\i0?\}/g, "</i>").replace(/\{[^}]*\}/g, "")
      .replace(/\\N|\\n/g, "\n").replace(/\\h/g, " ").split("\n").map((x) => x.trim()).filter(Boolean).join("\n");
    if (!metin) continue;
    if (bit <= bas) duzen.ters++;
    const acik = (metin.match(/<i>/g) ?? []).length > (metin.match(/<\/i>/g) ?? []).length;
    cikti.push({ bas, son: bit <= bas ? null : bit, metin: ust + metin + (acik ? "</i>" : "") });
  }
  if (!cikti.length) throw new AltyaziHatasi("Bu ASS dosyasında konuşma satırı yok.");
  cikti.sort((a, b) => a.bas - b.bas); // ASS'te sıra önemli değildir, hata sayılmaz
  return bitir("ass", cikti, duzen);
}

function bitir(tur, cikti, duzen) {
  for (let i = 1; i < cikti.length; i++) if (cikti[i].bas < cikti[i - 1].bas) duzen.sira++;
  const satirlar = cikti.map((s, i) => ({ id: i + 1, bas: s.bas, son: s.son ?? s.bas + okumaSuresi(s.metin), metin: s.metin }));
  satirlar.sort((a, b) => a.bas - b.bas || a.id - b.id);
  return { tur, satirlar, duzen };
}

const okumaSuresi = (metin) => Math.min(6000, Math.max(1200, metin.length * 55));
