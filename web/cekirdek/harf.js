// Bozuk Türkçe harfleri onarır. Dosya açılırken değil, daha önce yanlış açılıp
// yanlış kaydedildiyse harfler dosyanın içine bozuk yazılmıştır; burada geri çevrilir.

/* 1) UTF-8 yazıyı tek baytlık sanıp kaydetmiş: ş -> ÅŸ, ı -> Ä±, ’ -> â€™ */
const BAYT = new Map();
for (const kodlama of ["windows-1252", "windows-1254"]) {
  const harfler = new TextDecoder(kodlama).decode(Uint8Array.from({ length: 128 }, (_, i) => i + 128));
  [...harfler].forEach((h, i) => BAYT.set(h, i + 128));
}
for (let i = 0x80; i < 0xa0; i++) BAYT.set(String.fromCharCode(i), i);

/** "YÜRÜ…" gibi doğru yazılar da rastlantıyla geçerli diziye benzer. Bu yüzden yalnızca altyazıda beklenen harfler kabul edilir. */
const beklenen = (k) => (k >= 0xa0 && k <= 0x17f) || (k >= 0x2010 && k <= 0x203a) || k === 0x20ac || k === 0x2122
  || (k >= 0x2669 && k <= 0x266f) || (k >= 0x1f300 && k <= 0x1faff);

function utf8Geri(metin) {
  const harfler = [...metin];
  let sonuc = "", sayi = 0;
  for (let i = 0; i < harfler.length; i++) {
    const ilk = BAYT.get(harfler[i]);
    const boy = ilk >= 0xc2 && ilk <= 0xdf ? 2 : ilk >= 0xe0 && ilk <= 0xef ? 3 : ilk >= 0xf0 && ilk <= 0xf4 ? 4 : 0;
    if (boy) {
      const devam = harfler.slice(i + 1, i + boy).map((h) => BAYT.get(h));
      if (devam.length === boy - 1 && devam.every((b) => b >= 0x80 && b <= 0xbf)) {
        const kod = devam.reduce((k, b) => (k << 6) | (b & 63), ilk & (0xff >> (boy + 1)));
        // Denetim karakteri gerçek yazıda bulunmaz, varsa yazı iki kez bozulmuştur
        const denetim = kod >= 0x80 && kod < 0xa0 && /[\x80-\x9f]/.test(harfler[i + 1]);
        if (beklenen(kod) || denetim) { sonuc += String.fromCodePoint(kod); sayi++; i += boy - 1; continue; }
      }
    }
    sonuc += harfler[i];
  }
  return { metin: sonuc, sayi };
}

/* 2) Windows-1254 yazıyı Batı Avrupa ya da Orta Avrupa sanmış */
const BATI = { "þ": "ş", "ð": "ğ", "ý": "ı", "Þ": "Ş", "Ð": "Ğ", "Ý": "İ" };
const ORTA = { "ţ": "ş", "đ": "ğ", "ý": "ı", "Ţ": "Ş", "Đ": "Ğ", "Ý": "İ" };
const say = (metin, desen) => (metin.match(desen) ?? []).length;

/**
 * Dosyanın tamamına bakıp hangi çevirinin gerektiğine karar verir.
 * þ ð ý İzlandacada, ý Çekçede gerçek harftir. O dillerin öbür harfleri de varsa dokunulmaz.
 */
export function harfKarari(metin) {
  const bati = say(metin, /[þðýÞÐÝ]/g);
  if (bati) {
    const orta = say(metin, /[ţđŢĐ]/g);
    if (orta && !say(metin, /[şğıăčćžšěřůŞĞĂČĆŽŠ]/g)) return ORTA;
    const yabanci = say(metin, /[æøåáéíóúěščřžůťďňơưạảấầếềệộốồớờợụủứừựỳỷỹÆØÅÁÉÍÓÚĚŠČŘŽ]/g);
    if (yabanci <= bati * 0.2) return BATI;
  }
  return null;
}

/* 3) Yazının içinde kalmış HTML kodları */
const ADLI = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ccedil: "ç", Ccedil: "Ç", ouml: "ö", Ouml: "Ö", uuml: "ü", Uuml: "Ü", scedil: "ş", Scedil: "Ş", gbreve: "ğ", Gbreve: "Ğ", inodot: "ı", imath: "ı", Idot: "İ", acirc: "â", icirc: "î", ucirc: "û", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—" };
function htmlKodu(metin) {
  let sayi = 0;
  const cikti = metin.replace(/&(?:#(\d{2,6})|#x([\da-f]{2,5})|([a-z]{2,8}));/gi, (tam, on, onalti, ad) => {
    const kod = on ? Number(on) : onalti ? parseInt(onalti, 16) : 0;
    const harf = ad ? ADLI[ad] : kod >= 32 && kod <= 0x1faff && !(kod >= 0xd800 && kod <= 0xdfff) ? String.fromCodePoint(kod) : null;
    if (harf == null) return tam;
    sayi++;
    return harf;
  });
  return { metin: cikti, sayi };
}

/** Tek satırı onarır. karar: harfKarari sonucu. Dönen: { metin, sayi } */
export function harfOnar(metin, karar) {
  let sayi = 0;
  for (let tur = 0; tur < 3; tur++) { // iki kez üst üste bozulanlar da var
    const s = utf8Geri(metin);
    if (!s.sayi) break;
    metin = s.metin;
    sayi += s.sayi;
  }
  if (karar) metin = metin.replace(/[þðýÞÐÝţđŢĐ]/g, (h) => { if (!karar[h]) return h; sayi++; return karar[h]; });
  const kod = htmlKodu(metin);
  metin = kod.metin;
  sayi += kod.sayi;
  // "ş" bazen "s" + ayrı çengel, "İ" küçültülünce "i" + ayrı nokta olarak kalır
  const bilesik = metin.replace(/i\u0307/g, () => { sayi++; return "i"; }).replace(/\p{L}\p{M}+/gu, (h) => {
    const tek = h.normalize("NFC");
    if (tek !== h) sayi++;
    return tek;
  });
  return { metin: bilesik, sayi };
}

/** Geri getirilemeyecek harfler: yerine � ya da ? yazılmış. "Ne?Nasıl" gibi bitişikler de girebilir, o yüzden yalnızca sayılır. */
export const kayipHarf = (metin) => say(metin, /\uFFFD/g) + say(metin, /\p{L}\?(?=\p{Ll})/gu) + say(metin, /(?<=^|\s)\?(?=\p{Ll})/gmu);
