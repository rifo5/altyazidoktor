// Bütün düzeltmeler burada, hep aynı sırayla uygulanır. Kaynak satırlar hiç değişmez:
// her sonuç asıl dosyadan yeniden hesaplanır, bu yüzden her ayar geri alınabilir.
import { bol, enUzunSatir, etiketsiz, harfSayisi } from "./bol.js";
import { harfKarari, harfOnar, kayipHarf } from "./harf.js";

export const AYARLAR = {
  harf: true, cakisma: true, uzun: true, kisa: true,
  reklam: false, isitme: false, etiket: false,
  enCok: 42,
};

/** Bir dosyada kullanıcının yaptıkları. Zamanlar kaynağın (kaydırılmamış) zamanıdır.
 *  katilan: birleşik satır düzenlenince ilkinin içine giren öbür satırlar. */
export const YENI_DURUM = Object.freeze({
  kayma: 0, oran: 1, noktalar: [], bolumler: [], elle: {}, silinen: [], katilan: [], eklenen: [],
});

export const ARA = 40; // iki altyazı arasında bırakılan boşluk, bir kare kadar
const EN_AZ = 1000, RAHAT = 20, HIZLI = 25; // harf/saniye
const BIRLESTIR = 500;

// "biz", "me", "info" uzantıları yok: "Dur.biz gidelim" gibi boşluğu unutulmuş cümleler reklam sayılmasın
const REKLAM = /(?:https?:\/\/|www\.|\b[\w-]{3,}\.(?:com|net|org|tv|xyz|example)\b)|\b(?:vip member|advertise your product|reklam ver|en iyi (?:bahis|casino)|deneme bonusu|canlı bahis)\b/i;
const CEVIRMEN = /(?<!\p{L})(?:çeviri|çeviren|çevirmen|altyazı|translated|subtitles?|sync(?:ed)?|senkron|düzenleyen)\s*(?:by\b|:)/iu;
export const reklamMi = (metin) => REKLAM.test(etiketsiz(metin)) && !CEVIRMEN.test(etiketsiz(metin));

const BETIM = /\[[^\]\n]{1,80}\]|\((?=[^)]*\p{L})[^)\n]{2,60}\)|[♪♫♬]+/gu;
/** [kapı çalar], (gülüşmeler), ♪ gibi betimlemeleri çıkarır. */
export function betimsiz(metin) {
  if (!metin.match(BETIM)) return metin;
  return metin.replace(BETIM, "").split("\n").map((s) => s.replace(/\s{2,}/g, " ").trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(etiketsiz(s))).join("\n");
}
const ETIKETLI = /<\/?[a-z][^>]*>|\{\\[^}]*\}/i;
const ustte = (metin) => /\{\\an[789]\}/.test(metin);
const cokHizli = (s) => s.son - s.bas < 700 || harfSayisi(s.metin) / ((s.son - s.bas) / 1000) > HIZLI;

export const ileri = (d, ms, bas = ms) => Math.round((ms + bolumFarki(d, bas)) * d.oran + d.kayma);
export const geri = (d, ms, bas) => (ms - d.kayma) / d.oran - bolumFarki(d, bas);
const bolumFarki = (d, bas) => d.bolumler.reduce((t, b) => (bas >= b.bas ? t + b.fark : t), 0);

/** Yazıyla ilgili pahalı işler dosya başına bir kez yapılır, şerit çekilirken yalnızca zamanlar hesaplanır. */
const bellekler = new WeakMap();
function bellek(belge) {
  let b = bellekler.get(belge);
  if (!b) bellekler.set(belge, b = { karar: harfKarari(belge.satirlar.map((s) => s.metin).join("\n")), harf: new Map(), bol: new Map() });
  return b;
}
const hatirla = (depo, anahtar, hesap) => { let v = depo.get(anahtar); if (v === undefined) depo.set(anahtar, v = hesap()); return v; };

/** Kullanıcının ekleyip değiştirdikleriyle kaynak satırlar. */
export function kaynaklar(belge, d) {
  const silinen = new Set([...d.silinen, ...d.katilan]);
  return [...belge.satirlar, ...d.eklenen]
    .map((s) => (d.elle[s.id] ? { ...s, ...d.elle[s.id], elle: true } : s.elle ? s : { ...s, elle: false }))
    .filter((s) => !silinen.has(s.id))
    .sort((a, b) => a.bas - b.bas);
}

/** Dosyadaki dertleri sayar. Açık kapalı ayarlardan etkilenmez, yalnızca enCok harf sınırına bakar. */
export function muayene(belge, enCok = AYARLAR.enCok) {
  const tumu = belge.satirlar.map((s) => s.metin).join("\n");
  const { karar, harf } = bellek(belge);
  const b = { harf: 0, cakisma: 0, uzun: 0, kisa: 0, reklam: 0, isitme: 0, etiket: 0, kayip: kayipHarf(tumu), duzen: 0 };
  const sonBitis = { alt: null, ust: null };
  for (const s of belge.satirlar) {
    const { metin, sayi } = hatirla(harf, s.metin, () => harfOnar(s.metin, karar));
    b.harf += sayi;
    if (enUzunSatir(metin) > enCok) b.uzun++;
    if (reklamMi(metin)) b.reklam++;
    if (metin.match(BETIM)) b.isitme++;
    if (ETIKETLI.test(metin)) b.etiket++;
    if (metin && cokHizli({ ...s, metin })) b.kisa++;
    const yer = ustte(metin) ? "ust" : "alt";
    if (sonBitis[yer] != null && s.bas < sonBitis[yer]) b.cakisma++;
    sonBitis[yer] = Math.max(sonBitis[yer] ?? 0, s.son);
  }
  b.duzen = Object.values(belge.duzen).reduce((a, n) => a + n, 0);
  return b;
}

/**
 * Asıl iş. Dönen:
 *  satirlar: [{ kaynak: [id], bas, son, metin, neden: Set, elle }]
 *  cikan:    [{ id, neden }]  (reklam, isitme, bos, tasti)
 *  kalan:    { hizli }        (yer olmadığı için rahatlatılamayan satırlar)
 */
export function duzelt(belge, durum = YENI_DURUM, ayarlar = AYARLAR) {
  const a = { ...AYARLAR, ...ayarlar }, d = { ...YENI_DURUM, ...durum };
  const b = bellek(belge);
  const cikan = [];
  let satirlar = [];

  for (const s of kaynaklar(belge, d)) {
    const neden = new Set();
    let metin = s.metin;
    if (s.elle) neden.add("elle");
    else {
      if (a.harf) { const o = hatirla(b.harf, metin, () => harfOnar(s.metin, b.karar)); if (o.sayi) { neden.add("harf"); metin = o.metin; } }
      if (a.reklam && reklamMi(metin)) { cikan.push({ id: s.id, neden: "reklam" }); continue; }
      if (a.isitme) { const y = betimsiz(metin); if (y !== metin) { neden.add("isitme"); metin = y; } }
      if (a.etiket && ETIKETLI.test(metin)) { neden.add("etiket"); metin = etiketsiz(metin); }
      metin = metin.split("\n").map((x) => x.replace(/[ \t\u00a0]+/g, " ").trim()).filter(Boolean).join("\n");
    }
    if (!etiketsiz(metin).trim()) { cikan.push({ id: s.id, neden: neden.has("isitme") ? "isitme" : "bos" }); continue; }
    const bas = ileri(d, s.bas), son = ileri(d, s.son, s.bas);
    if (son <= 0) { cikan.push({ id: s.id, neden: "tasti" }); continue; }
    satirlar.push({ kaynak: [s.id], bas: Math.max(0, bas), son, metin, neden, elle: s.elle });
  }
  satirlar.sort((x, y) => x.bas - y.bas);

  if (a.cakisma) satirlar = cakismaCoz(satirlar);
  if (a.uzun) satirlar = satirlar.flatMap((s) => uzunCoz(s, a.enCok, b.bol));
  let hizli = 0;
  satirlar.forEach((s, i) => {
    if (s.elle || !cokHizli(s)) return;
    if (a.kisa) {
      const sonraki = satirlar.slice(i + 1).find((x) => ustte(x.metin) === ustte(s.metin));
      const hedef = s.bas + Math.max(EN_AZ, Math.min(7000, (harfSayisi(s.metin) / RAHAT) * 1000));
      const son = Math.round(Math.min(hedef, (sonraki?.bas ?? Infinity) - ARA));
      if (son > s.son) { s.son = son; s.neden.add("kisa"); }
    }
    if (cokHizli(s)) { s.hizli = true; hizli++; }
  });
  return { satirlar, cikan, kalan: { hizli } };
}

/** Üst üste binenler: önceki, sonraki başlamadan biter. Neredeyse aynı anda başlıyorlarsa tek altyazı olurlar. */
function cakismaCoz(satirlar) {
  const cikti = [];
  const sonuncu = { alt: null, ust: null }; // {\an8} ile yukarı yazılanlar alttakiyle çakışmış sayılmaz
  for (const s of satirlar) {
    const yer = ustte(s.metin) ? "ust" : "alt", o = sonuncu[yer];
    if (o && s.bas < o.son) {
      if (s.bas - o.bas < BIRLESTIR) {
        o.neden.add("cakisma");
        s.neden.forEach((n) => o.neden.add(n));
        o.kaynak.push(...s.kaynak);
        o.son = Math.max(o.son, s.son);
        const ayni = etiketsiz(o.metin).trim() === etiketsiz(s.metin).trim();
        if (!ayni) o.metin += `\n${s.metin.replace(/^\{\\an\d\}/, "")}`;
        o.elle ||= s.elle;
        continue;
      }
      o.son = Math.max(o.bas + 1, s.bas - ARA);
      o.neden.add("cakisma");
    }
    cikti.push(s);
    sonuncu[yer] = s;
  }
  return cikti;
}

function uzunCoz(s, enCok, depo) {
  if (s.elle || enUzunSatir(s.metin) <= enCok) return [s];
  const sure = s.son - s.bas;
  const enCokParca = Math.min(9, Math.max(1, Math.floor(sure / EN_AZ)));
  const parca = hatirla(depo, `${enCok}|${enCokParca}|${s.metin}`, () => bol(s.metin, enCok, enCokParca));
  if (parca.length === 1) {
    if (parca[0] !== s.metin) s.neden.add("uzun");
    return [{ ...s, metin: parca[0] }];
  }
  const agirlik = parca.map(harfSayisi), toplam = agirlik.reduce((x, y) => x + y, 0);
  let gecen = 0;
  return parca.map((metin, i) => {
    const bas = Math.round(s.bas + (sure * gecen) / toplam);
    gecen += agirlik[i];
    const son = i === parca.length - 1 ? s.son : Math.round(s.bas + (sure * gecen) / toplam) - ARA;
    return { ...s, kaynak: [...s.kaynak], bas, son, metin, neden: new Set([...s.neden, "uzun"]), parca: i };
  });
}

/* ---- Filmle eşitleme ---- */

export const HIZLAR = [
  ["25 yerine 23,976", 25 / 23.976], ["25 yerine 24", 25 / 24], ["24 yerine 23,976", 24 / 23.976],
  ["23,976 yerine 25", 23.976 / 25], ["24 yerine 25", 24 / 25], ["23,976 yerine 24", 23.976 / 24],
];
export const hizAdi = (oran) => HIZLAR.find(([, o]) => Math.abs(o - oran) < 0.0006)?.[0] ?? null;

/**
 * Bir nokta kaydırır, iki nokta hem kaydırır hem hızı düzeltir.
 * noktalar: [{ id, bas, filmde }] (bas: satırın kaynaktaki başı). Dönen: { kayma, oran } ya da { hata }
 */
export function noktadan(noktalar, durum = YENI_DURUM) {
  const n = noktalar.map((x) => ({ x: x.bas + bolumFarki({ ...YENI_DURUM, ...durum }, x.bas), y: x.filmde })).sort((a, b) => a.x - b.x);
  if (!n.length) return { kayma: 0, oran: 1 };
  if (n.length === 1) return { oran: durum.oran ?? 1, kayma: Math.round(n[0].y - n[0].x * (durum.oran ?? 1)) };
  const [p, q] = [n[0], n.at(-1)];
  if (q.x - p.x < 60000) return { hata: "İki nokta birbirine çok yakın. Aralarında en az bir dakika olsun, biri başlarda biri sonlarda en iyisi." };
  const oran = (q.y - p.y) / (q.x - p.x);
  if (!(oran > 0.9 && oran < 1.1)) return { hata: "Bu iki nokta birbirini tutmuyor. Büyük olasılıkla cümlelerden biri yanlış seçildi." };
  return { oran, kayma: Math.round(p.y - p.x * oran) };
}
