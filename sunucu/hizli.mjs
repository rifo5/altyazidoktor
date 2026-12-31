// Arayüz açmadan düzeltir: dosyayı okur, bulduğu dertleri onarır, yanına yazar.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { coz } from "../web/cekirdek/coz.js";
import { AYARLAR, duzelt, muayene, YENI_DURUM } from "../web/cekirdek/duzelt.js";
import { kodla, oku } from "../web/cekirdek/kodlama.js";
import { srtYaz } from "../web/cekirdek/yaz.js";
import { kaymaYaz } from "../web/cekirdek/zaman.js";

export function hizliDuzelt(yol, yazici, kayma = 0) {
  const { metin } = oku(new Uint8Array(readFileSync(yol)));
  const belge = coz(metin), bulgu = muayene(belge);
  const sonuc = duzelt(belge, { ...YENI_DURUM, kayma }, AYARLAR);
  if (!sonuc.satirlar.length) throw new Error("Bu kaymayla bütün satırlar filmin başından önceye düşüyor.");
  const { yol: yeni } = yazici.yanina(yol, kodla(srtYaz(sonuc.satirlar)).bayt);
  const yapilan = [
    bulgu.harf && `${bulgu.harf} bozuk harf`, bulgu.cakisma && `${bulgu.cakisma} üst üste binme`,
    bulgu.uzun && `${bulgu.uzun} uzun satır`, bulgu.duzen && `${bulgu.duzen} dosya düzeni hatası`,
  ].filter(Boolean);
  const not = [];
  if (kayma) not.push(`${kaymaYaz(kayma)} saniye kaydırıldı.`);
  if (bulgu.kayip) not.push(`${bulgu.kayip} harf dosyada "?" olarak kayıtlı, geri getirilemez.`);
  if (sonuc.kalan.hizli) not.push(`${sonuc.kalan.hizli} satır hâlâ hızlı geçiyor, uzatacak yer yok.`);
  const tasan = sonuc.cikan.filter((c) => c.neden === "tasti").length;
  if (tasan) not.push(`${tasan} satır filmin başından önceye düştü, çıkarıldı.`);
  return { ad: basename(yol), yeni: basename(yeni), yapilan, not };
}
