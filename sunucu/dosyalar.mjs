// Diskteki altyazı ve filmleri bulur, eşleştirir, düzeltilmişi yanına yazar.
import { existsSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { bolumNo, filmEsle } from "../web/cekirdek/eslestir.js";

export const ALTYAZI = new Set([".srt", ".vtt", ".ass", ".ssa"]);
export const FILM = new Set([".mp4", ".m4v", ".mkv", ".webm", ".mov", ".ogv", ".avi", ".ts", ".m2ts", ".wmv", ".mpg", ".mpeg"]);
/** Kendi çıktımız klasörden yeniden açılmaz */
const BIZIM = /\.duzeltilmis(-\d+)?\.\w+$/;
const uz = (ad) => extname(ad).toLowerCase();
const EN_COK_DOSYA = 300, EN_BUYUK = 20 * 1024 * 1024;

const sirala = (a, b) => basename(a).localeCompare(basename(b), "tr", { numeric: true });

function klasorOku(klasor, derinlik = 1) {
  const altyazi = [], film = [];
  let icerik = [];
  try { icerik = readdirSync(klasor, { withFileTypes: true }); } catch { return { altyazi, film }; }
  for (const g of icerik) {
    const yol = join(klasor, g.name);
    if (g.isDirectory()) {
      if (derinlik > 0 && !g.name.startsWith(".") && g.name !== "node_modules") {
        const alt = klasorOku(yol, derinlik - 1);
        altyazi.push(...alt.altyazi);
        film.push(...alt.film);
      }
    } else if (ALTYAZI.has(uz(g.name)) && !BIZIM.test(g.name)) altyazi.push(yol);
    else if (FILM.has(uz(g.name))) film.push(yol);
  }
  return { altyazi, film };
}

/** Önce adından, olmazsa aynı klasördeki tek filmden. */
export function filmBul(altyazi, filmler) {
  const adas = filmEsle(altyazi, filmler);
  if (adas || bolumNo(altyazi)) return adas;
  const yanindaki = filmler.filter((f) => dirname(f) === dirname(altyazi) || dirname(f) === dirname(dirname(altyazi)));
  return yanindaki.length === 1 && !bolumNo(yanindaki[0]) ? yanindaki[0] : null;
}

/** Komutla verilen dosya ve klasörlerden açılacakların listesini çıkarır. */
export function topla(yollar) {
  const altyazi = new Set(), film = new Set(), sorun = [];
  for (const verilen of yollar) {
    const yol = resolve(verilen);
    if (!existsSync(yol)) { sorun.push(`Bulunamadı: ${verilen}`); continue; }
    if (statSync(yol).isDirectory()) {
      const k = klasorOku(yol);
      k.altyazi.sort(sirala).forEach((y) => altyazi.add(y));
      k.film.forEach((y) => film.add(y));
      if (!k.altyazi.length) sorun.push(`İçinde altyazı yok: ${verilen}`);
    } else if (ALTYAZI.has(uz(yol))) {
      altyazi.add(yol);
      klasorOku(dirname(yol), 0).film.forEach((y) => film.add(y));
    } else if (FILM.has(uz(yol))) {
      film.add(yol);
      const yaninda = klasorOku(dirname(yol)).altyazi.filter((a) => filmBul(a, [yol]));
      yaninda.sort(sirala).forEach((y) => altyazi.add(y));
      if (!yaninda.length) sorun.push(`Yanında altyazı bulamadım: ${verilen}`);
    } else sorun.push(`Altyazı ya da film değil: ${verilen}`);
  }
  const filmler = [...film];
  const secilen = [...altyazi].filter((y) => {
    if (statSync(y).size <= EN_BUYUK) return true;
    sorun.push(`Altyazı olamayacak kadar büyük: ${basename(y)}`);
    return false;
  }).slice(0, EN_COK_DOSYA);
  return { altyazilar: secilen.map((yol) => ({ yol, film: filmBul(yol, filmler) })), filmler, sorun };
}

/** Bu çalıştırmada bizim yazdıklarımız. Yalnızca bunların üstüne yeniden yazılabilir. */
export class Yazici {
  #bizim = new Set();
  #bos(yol) { return !existsSync(yol) || this.#bizim.has(yol.toLowerCase()); }

  #yaz(yol, bayt) {
    const gecici = `${yol}.${process.pid}.gecici`;
    writeFileSync(gecici, bayt, { flag: "wx" });
    renameSync(gecici, yol);
    this.#bizim.add(yol.toLowerCase());
    return yol;
  }

  /** Film.srt -> Film.duzeltilmis.srt. Aynı adda başka dosya varsa sonuna sayı ekler. */
  yanina(kaynak, bayt, uzanti = ".srt") {
    const govde = join(dirname(kaynak), basename(kaynak, extname(kaynak)).replace(/\.duzeltilmis(-\d+)?$/, ""));
    let yol = `${govde}.duzeltilmis${uzanti}`;
    for (let i = 2; !this.#bos(yol); i++) yol = `${govde}.duzeltilmis-${i}${uzanti}`;
    return { yol: this.#yaz(yol, bayt), yedek: null };
  }

  /** Filmle aynı adı verir. O adda dosya varsa silmez, sonuna .yedek ekler. */
  filmAdiyla(kaynak, film, bayt, uzanti = ".srt") {
    const hedef = join(dirname(film ?? kaynak), basename(film ?? kaynak, extname(film ?? kaynak)) + uzanti);
    let yedek = null;
    if (!this.#bos(hedef)) {
      yedek = `${hedef}.yedek`;
      for (let i = 2; existsSync(yedek); i++) yedek = `${hedef}.yedek${i}`;
      renameSync(hedef, yedek);
    }
    return { yol: this.#yaz(hedef, bayt), yedek };
  }
}
