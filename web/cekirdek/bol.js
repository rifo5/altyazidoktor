// Uzun satırı anlamlı yerinden böler. Sığmıyorsa iki altyazıya ayırır.

const ETIKET = /<\/?[a-z][^>]*>|\{\\[^}]*\}/gi;
export const etiketsiz = (metin) => metin.replace(ETIKET, "");
const boy = (metin) => [...etiketsiz(metin)].length;
export const enUzunSatir = (metin) => Math.max(0, ...metin.split("\n").map(boy));
export const harfSayisi = (metin) => boy(metin.replace(/\n/g, " "));

/** Boşluktan ayırır ama <font color="..."> gibi etiketlerin içindeki boşluğa dokunmaz. */
function kelimeler(metin) {
  const cikti = [];
  let kelime = "";
  for (const [parca] of metin.matchAll(/<\/?[a-z][^>]*>|\{\\[^}]*\}|\s+|[^\s<{]+|[<{]/gi)) {
    if (/^\s+$/.test(parca)) { if (kelime) cikti.push(kelime); kelime = ""; } else kelime += parca;
  }
  if (kelime) cikti.push(kelime);
  return cikti;
}

const BAGLAC = /^(ve|veya|ya|ama|fakat|ancak|çünkü|eğer|ki|ne|hem|yoksa|sonra|diye|için|gibi|kadar|ile|and|but|or|because|that|if)$/i;
const SONA_YAKISAN = /^(ki|diye|için|gibi|kadar|ile|sonra)$/i;
const yalin = (k) => etiketsiz(k).replace(/[^\p{L}\p{N}]/gu, "");

/** İki kelimenin arasından bölmenin bedeli: cümle sonu en iyi, "ve" ile önceki kelimenin arası iyi, "bir | elma" kötü. */
function kesmeBedeli(onceki, sonraki) {
  const o = etiketsiz(onceki);
  if (/[.!?…]["”’)]?$/.test(o)) return -260;
  if (/[,;:]["”’)]?$/.test(o)) return -150;
  const s = yalin(sonraki);
  if (SONA_YAKISAN.test(s)) return 120;
  if (BAGLAC.test(s)) return -90;
  if (BAGLAC.test(yalin(onceki)) && !SONA_YAKISAN.test(yalin(onceki))) return 120;
  if (/^(bir|bu|şu|o|her|çok|en|daha|\d+)$/i.test(yalin(onceki))) return 100;
  return 0;
}

/** Kelimeleri tam n satıra dizer, en dengeli dizilişi seçer. */
function diz(kelime, n, enCok, grup) {
  const uzunluk = kelime.map(boy);
  const enIyi = Array.from({ length: n + 1 }, () => new Array(kelime.length + 1).fill(null));
  enIyi[0][0] = { bedel: 0, nereden: 0 };
  const toplam = uzunluk.reduce((a, b) => a + b + 1, -1);
  const ideal = Math.min(enCok, toplam / n);
  for (let s = 1; s <= n; s++) {
    for (let son = s; son <= kelime.length; son++) {
      let en = -1;
      for (let bas = son - 1; bas >= s - 1; bas--) {
        en += uzunluk[bas] + 1;
        if (en > enCok && bas < son - 1) break;
        const once = enIyi[s - 1][bas];
        if (!once) continue;
        let bedel = once.bedel + (en - ideal) ** 2 + (en > enCok ? 1e6 : 0);
        // Yeni altyazıya geçilen yer cümle ya da virgül sonuna gelsin
        if (bas > 0) bedel += kesmeBedeli(kelime[bas - 1], kelime[bas]) * ((s - 1) % grup === 0 ? 2.5 : 1);
        if (!enIyi[s][son] || bedel < enIyi[s][son].bedel) enIyi[s][son] = { bedel, nereden: bas };
      }
    }
  }
  if (!enIyi[n][kelime.length]) return null;
  const satir = [];
  for (let s = n, son = kelime.length; s > 0; s--) {
    const { nereden } = enIyi[s][son];
    satir.unshift(kelime.slice(nereden, son).join(" "));
    son = nereden;
  }
  return { satir, bedel: enIyi[n][kelime.length].bedel };
}

const kacSatir = (kelime, enCok) => {
  let n = 1, en = -1;
  for (const k of kelime) { const b = boy(k); if (en + b + 1 > enCok && en >= 0) { n++; en = b; } else en += b + 1; }
  return n;
};

const TIRE = /^(?:<[^>]+>|\{[^}]*\})*\s*[-–—]\s*\S/;

/** Konuşmacıları ayırır: "- Geldin mi?" / "- Geldim." birbirine karışmasın. */
function paragraflar(metin) {
  const satir = metin.split("\n");
  if (satir.filter((s) => TIRE.test(s)).length < 2 && !TIRE.test(satir[1] ?? "")) return [satir.join(" ")];
  const p = [];
  for (const s of satir) { if (TIRE.test(s) || !p.length) p.push(s); else p[p.length - 1] += ` ${s}`; }
  return p;
}

/** Bölünmüş parçalarda açık kalan etiketi kapatıp sonrakinde yeniden açar. */
function etiketTamamla(parcalar) {
  let acik = [], konum = "";
  return parcalar.map((p, i) => {
    let bas = (i > 0 ? konum : "") + acik.join("");
    if (i === 0) konum = /\{\\an?\d+\}/.exec(p)?.[0] ?? "";
    for (const [e] of p.matchAll(/<\/?[a-z][^>]*>/gi)) {
      const ad = /^<\/?([a-z]+)/i.exec(e)[1].toLowerCase();
      if (e[1] !== "/") acik.push(e);
      else { const yer = acik.findLastIndex((a) => a.toLowerCase().startsWith(`<${ad}`)); if (yer >= 0) acik.splice(yer, 1); }
    }
    return bas + p + acik.toReversed().map((a) => `</${/^<([a-z]+)/i.exec(a)[1]}>`).join("");
  });
}

/**
 * Metni en çok iki satırlık parçalara ayırır.
 * enCokParca: süre kaç altyazıya yetiyor. Dönen: ["satır\nsatır", ...]
 */
export function bol(metin, enCok, enCokParca = 1) {
  if (enUzunSatir(metin) <= enCok) return [metin];
  const p = paragraflar(metin).map(kelimeler);
  if (p.length === 1) {
    const kelime = p[0], az = kacSatir(kelime, enCok);
    if (az <= 2 || enCokParca < 2) {
      const n = Math.min(Math.max(2, az), kelime.length);
      return [(diz(kelime, n, enCok, n) ?? { satir: [kelime.join(" ")] }).satir.join("\n")];
    }
    const grup = Math.min(enCokParca, Math.ceil(az / 2));
    let secilen = null;
    for (let n = az; n <= Math.max(az, grup * 2); n++) {
      const d = diz(kelime, n, enCok, Math.ceil(n / grup));
      if (d && (!secilen || d.bedel / n < secilen.bedel / secilen.satir.length)) secilen = d;
    }
    const boyut = Math.ceil(secilen.satir.length / grup), parca = [];
    for (let i = 0; i < secilen.satir.length; i += boyut) parca.push(secilen.satir.slice(i, i + boyut).join("\n"));
    return etiketTamamla(parca);
  }
  // Karşılıklı konuşma: her konuşmacı kendi satırlarında kalır
  const satirlar = p.map((k) => { const n = kacSatir(k, enCok); return n === 1 ? [k.join(" ")] : diz(k, n, enCok, 2).satir; });
  const toplam = satirlar.reduce((a, s) => a + s.length, 0);
  if (toplam <= 2 || enCokParca < 2) return [satirlar.flat().join("\n")];
  const parca = [];
  for (const s of satirlar) {
    for (let i = 0; i < s.length; i += 2) {
      const ekle = s.slice(i, i + 2);
      const sonuncu = parca.at(-1);
      if (sonuncu && (parca.length >= enCokParca || sonuncu.length + ekle.length <= 2)) sonuncu.push(...ekle); else parca.push(ekle);
    }
  }
  return etiketTamamla(parca.map((x) => x.join("\n")));
}
