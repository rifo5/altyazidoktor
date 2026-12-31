// Altyazı siteleri dosyayı ZIP içinde verir: içinden altyazıları alır. Çoklu indirmede de ZIP yazar.

const EN_COK = 30 * 1024 * 1024;
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
export function crc32(bayt) {
  let c = 0xffffffff;
  for (const b of bayt) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export const zipMi = (b) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4;
export const rarMi = (b) => b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72 && b[3] === 0x21;

async function ac(sikisik, sinir) {
  const okur = new Blob([sikisik]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parca = [];
  let boy = 0;
  for (;;) {
    const { done, value } = await okur.read();
    if (done) break;
    boy += value.length;
    if (boy > sinir) { await okur.cancel(); throw new Error("ZIP içindeki dosya çok büyük"); }
    parca.push(value);
  }
  const cikti = new Uint8Array(boy);
  let yer = 0;
  for (const p of parca) { cikti.set(p, yer); yer += p.length; }
  return cikti;
}

/** Süzgece uyan dosyaları açar: [{ ad, bayt }] */
export async function zipOku(bayt, uygunMu) {
  const g = new DataView(bayt.buffer, bayt.byteOffset, bayt.byteLength);
  let son = bayt.length - 22;
  while (son >= 0 && g.getUint32(son, true) !== 0x06054b50) son--;
  if (son < 0) throw new Error("ZIP dosyası yarım kalmış ya da bozuk");
  const adet = g.getUint16(son + 10, true);
  let yer = g.getUint32(son + 16, true), kalan = EN_COK;
  const cikti = [];
  for (let i = 0; i < adet && yer + 46 <= bayt.length && g.getUint32(yer, true) === 0x02014b50; i++) {
    const bayrak = g.getUint16(yer + 8, true), yontem = g.getUint16(yer + 10, true), boy = g.getUint32(yer + 20, true);
    const adBoy = g.getUint16(yer + 28, true), ekBoy = g.getUint16(yer + 30, true), notBoy = g.getUint16(yer + 32, true);
    const baslik = g.getUint32(yer + 42, true), hamAd = bayt.subarray(yer + 46, yer + 46 + adBoy);
    yer += 46 + adBoy + ekBoy + notBoy;
    let ad;
    try { ad = new TextDecoder("utf-8", { fatal: true }).decode(hamAd); } catch { ad = new TextDecoder("windows-1254").decode(hamAd); }
    ad = ad.split(/[\\/]/).at(-1);
    if (!ad || !uygunMu(ad)) continue;
    if (bayrak & 1) throw new Error("ZIP dosyası şifreli, önce kendin çıkarman gerek");
    const bas = baslik + 30 + g.getUint16(baslik + 26, true) + g.getUint16(baslik + 28, true);
    const govde = bayt.subarray(bas, bas + boy);
    if (yontem !== 0 && yontem !== 8) throw new Error("ZIP dosyası bilmediğim bir yöntemle sıkıştırılmış");
    const acik = yontem === 8 ? await ac(govde, kalan) : govde.slice();
    kalan -= acik.length;
    if (kalan < 0) throw new Error("ZIP içindeki dosyalar çok büyük");
    cikti.push({ ad, bayt: acik });
  }
  return cikti;
}

/** Sıkıştırmadan ZIP yazar. dosyalar: [{ ad, bayt }] */
export function zipYaz(dosyalar, an = new Date()) {
  const saat = (an.getHours() << 11) | (an.getMinutes() << 5) | (an.getSeconds() >> 1);
  const gun = ((an.getFullYear() - 1980) << 9) | ((an.getMonth() + 1) << 5) | an.getDate();
  const parca = [], dizin = [];
  let yer = 0;
  for (const { ad, bayt } of dosyalar) {
    const adBayt = new TextEncoder().encode(ad), crc = crc32(bayt);
    const ortak = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0x0800], [4, 0], [6, saat], [8, gun]].forEach(([k, d]) => ortak.setUint16(k, d, true));
    [[10, crc], [14, bayt.length], [18, bayt.length]].forEach(([k, d]) => ortak.setUint32(k, d, true));
    ortak.setUint16(22, adBayt.length, true);
    const o = new Uint8Array(ortak.buffer);
    parca.push(Uint8Array.of(0x50, 0x4b, 3, 4), o, adBayt, bayt);
    const kuyruk = new DataView(new ArrayBuffer(14));
    kuyruk.setUint32(10, yer, true);
    dizin.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), o, new Uint8Array(kuyruk.buffer), adBayt);
    yer += 30 + adBayt.length + bayt.length;
  }
  const dizinBoy = dizin.reduce((t, p) => t + p.length, 0);
  const son = new DataView(new ArrayBuffer(22));
  son.setUint32(0, 0x06054b50, true);
  son.setUint16(8, dosyalar.length, true);
  son.setUint16(10, dosyalar.length, true);
  son.setUint32(12, dizinBoy, true);
  son.setUint32(16, yer, true);
  const hepsi = [...parca, ...dizin, new Uint8Array(son.buffer)];
  const cikti = new Uint8Array(yer + dizinBoy + 22);
  let k = 0;
  for (const p of hepsi) { cikti.set(p, k); k += p.length; }
  return cikti;
}
