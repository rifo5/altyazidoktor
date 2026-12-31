import assert from "node:assert/strict";
import { test } from "node:test";
import { harfKarari, harfOnar, kayipHarf } from "../web/cekirdek/harf.js";
import { kodla, oku } from "../web/cekirdek/kodlama.js";

const DOGRU = "Şu çocuğun ışığı söndü, İğrenç bir gün! Ğ harfiyle başlayan kelime yok. Üzgün müsün, Çağrı Öz?";
const onar = (m) => harfOnar(m, harfKarari(m)).metin;
const oku1252 = (bayt) => new TextDecoder("windows-1252").decode(bayt);
const c1254 = (m) => kodla(m, "windows-1254").bayt;
const utf8 = (m) => new TextEncoder().encode(m);

test("Windows-1254 yazı Batı Avrupa sanılmışsa þ ð ý geri çevrilir", () => {
  const bozuk = oku1252(c1254(DOGRU));
  assert.match(bozuk, /Þu çocuðun ýþýðý/);
  assert.equal(onar(bozuk), DOGRU);
});
test("Windows-1254 yazı Orta Avrupa sanılmışsa ţ đ ý geri çevrilir", () => {
  const bozuk = new TextDecoder("windows-1250").decode(c1254("Şu ışığın sahibi şimdi değil"));
  assert.equal(onar(bozuk), "Şu ışığın sahibi şimdi değil");
});
test("UTF-8 yazı tek baytlık sanılmışsa geri çevrilir", () => {
  for (const k of ["windows-1252", "windows-1254", "latin1"]) {
    const bozuk = k === "latin1" ? Buffer.from(utf8(DOGRU + " “tırnak” … ♪")).toString("latin1") : new TextDecoder(k).decode(utf8(DOGRU + " “tırnak” … ♪"));
    assert.equal(onar(bozuk), DOGRU + " “tırnak” … ♪", k);
  }
});
test("iki kez bozulmuş yazı da düzelir", () => {
  const bir = oku1252(utf8(DOGRU));
  assert.equal(onar(oku1252(utf8(bir))), DOGRU);
});
test("doğru yazıya dokunulmaz", () => {
  for (const m of [DOGRU, "YÜRÜ… Hadi YÜRÜ”", "Vallâ…” dedi", "TRT’nin İ’si", "HÂLÂ… HÂLÂ”", "café, señor, Ångström, naïve", "Ne? Nasıl?"]) {
    assert.deepEqual(harfOnar(m, harfKarari(m)), { metin: m, sayi: 0 });
  }
});
test("þ ð ý başka dilde gerçek harfse kalır", () => {
  for (const m of ["Það er gott að sjá þig, góðan daginn", "Dobrý den, jak se máš? Příliš žluťoučký kůň", "Það var ævintýri í þorpinu, bróðir"]) assert.equal(onar(m), m);
});
test("HTML kodları ve ayrı yazılmış noktalar birleşir", () => {
  assert.equal(onar("&#351;imdi &ccedil;ok &#x131;s&#305;nd&#305;, Tom &amp; Jerry &bilinmeyen;"), "şimdi çok ısındı, Tom & Jerry &bilinmeyen;");
  assert.equal(onar("s\u0327imdi g\u0306 i\u0307yi"), "şimdi ğ iyi");
});
test("kaybolan harfler sayılır, soru cümlesi sayılmaz", () => {
  assert.equal(kayipHarf("De?il mi? ?imdi de\uFFFDil"), 3);
  assert.equal(kayipHarf("Ne? Nasıl? Geldin mi?\nEvet?"), 0);
});

test("kodlama kendiliğinden bulunur", () => {
  assert.equal(oku(utf8(DOGRU)).kodlama, "utf-8");
  assert.equal(oku(c1254(DOGRU)).kodlama, "windows-1254");
  assert.equal(oku(c1254(DOGRU)).metin, DOGRU);
  assert.equal(oku(kodla(DOGRU).bayt).metin, DOGRU, "BOM metne karışmaz");
  for (const bom of [true, false]) {
    const b = new Uint8Array(Buffer.from((bom ? "\uFEFF" : "") + DOGRU, "utf16le"));
    assert.deepEqual(oku(b), { metin: DOGRU, kodlama: "utf-16le", karisik: false });
  }
});
test("yarısı UTF-8 yarısı Windows-1254 olan dosya satır satır okunur", () => {
  const b = Uint8Array.from([...utf8("şimdi\n"), ...c1254("ışık değil\n"), ...utf8("düz\nçığ")]);
  const s = oku(b);
  assert.equal(s.metin, "şimdi\nışık değil\ndüz\nçığ");
  assert.equal(s.karisik, true);
});
test("Windows-1254'e çevrilemeyenler söylenir", () => {
  const { bayt, eksik } = kodla("ş ♪ ă “a”", "windows-1254");
  assert.equal(new TextDecoder("windows-1254").decode(bayt), "ş ? a “a”");
  assert.deepEqual(eksik, ["♪", "ă"]);
});
