import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { test } from "node:test";
import { crc32, zipMi, zipOku, zipYaz } from "../web/cekirdek/zip.js";

const b = (m) => new TextEncoder().encode(m);
/** Sıkıştırılmış ZIP'i uygulamanın kodunu kullanmadan elle kurar. */
function sikisikZip(dosyalar, { sifreli = false } = {}) {
  const govde = [], dizin = [];
  let yer = 0;
  for (const [ad, metin] of dosyalar) {
    const a = Buffer.from(ad), s = deflateRawSync(metin), o = Buffer.alloc(26);
    o.writeUInt16LE(20, 0); o.writeUInt16LE(sifreli ? 1 : 0, 2); o.writeUInt16LE(8, 4); o.writeUInt32LE(crc32(b(metin)), 10);
    o.writeUInt32LE(s.length, 14); o.writeUInt32LE(b(metin).length, 18); o.writeUInt16LE(a.length, 22);
    const k = Buffer.alloc(14); k.writeUInt32LE(yer, 10);
    govde.push(Buffer.from("PK\x03\x04"), o, a, s);
    dizin.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), o, k, a);
    yer += 30 + a.length + s.length;
  }
  const d = Buffer.concat(dizin), son = Buffer.alloc(22);
  son.write("PK\x05\x06", "latin1"); son.writeUInt16LE(dosyalar.length, 8); son.writeUInt16LE(dosyalar.length, 10); son.writeUInt32LE(d.length, 12); son.writeUInt32LE(yer, 16);
  return new Uint8Array(Buffer.concat([...govde, d, son]));
}
const srtMi = (ad) => ad.endsWith(".srt");

test("sıkıştırılmış ZIP içinden yalnızca altyazılar gelir", async () => {
  const z = sikisikZip([["Dizi/Bölüm 1.srt", "bir ş"], ["oku.txt", "x"], ["Bölüm 2.srt", "iki"]]);
  assert.ok(zipMi(z));
  assert.deepEqual((await zipOku(z, srtMi)).map((x) => [x.ad, new TextDecoder().decode(x.bayt)]), [["Bölüm 1.srt", "bir ş"], ["Bölüm 2.srt", "iki"]]);
});
test("bozuk ve şifreli ZIP anlaşılır hata verir", async () => {
  await assert.rejects(zipOku(b("PK\x03\x04yarım kalmış dosya"), srtMi), /yarım/);
  await assert.rejects(zipOku(sikisikZip([["a.srt", "x"]], { sifreli: true }), srtMi), /şifreli/);
});
test("yazılan ZIP geri okunur, CRC doğrudur", async () => {
  assert.equal(crc32(b("123456789")), 0xcbf43926);
  const z = zipYaz([{ ad: "Şu.srt", bayt: b("bir") }, { ad: "bu.srt", bayt: b("") }]);
  assert.deepEqual((await zipOku(z, srtMi)).map((x) => [x.ad, x.bayt.length]), [["Şu.srt", 3], ["bu.srt", 0]]);
});
