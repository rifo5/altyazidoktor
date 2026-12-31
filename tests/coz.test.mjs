import assert from "node:assert/strict";
import { test } from "node:test";
import { coz, AltyaziHatasi } from "../web/cekirdek/coz.js";
import { srtYaz, vttYaz } from "../web/cekirdek/yaz.js";
import { cozZaman, elleKayma, elleZaman, kaymaYaz, kisaYaz, yazSrt } from "../web/cekirdek/zaman.js";

const sade = (b) => b.satirlar.map((s) => [s.bas, s.son, s.metin]);
const duzgun = "1\r\n00:00:01,000 --> 00:00:02,500\r\nMerhaba\r\ndünya\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nNasılsın?\r\n";

test("düzgün dosya olduğu gibi okunur, yazılınca aynısı çıkar", () => {
  const b = coz(duzgun);
  assert.deepEqual(sade(b), [[1000, 2500, "Merhaba\ndünya"], [3000, 4000, "Nasılsın?"]]);
  assert.ok(Object.values(b.duzen).every((n) => n === 0));
  assert.equal(srtYaz(b.satirlar), duzgun);
});
test("eksik numara, eksik boş satır ve farklı zaman yazımı toparlanır", () => {
  const b = coz("00:00:01,000 --> 00:00:02,000\nBir\n7\n0:0:3.5 -> 00:00:04:250\nİki\n00:00:05,000-->00:00:06,000 X1:40 X2:600\nÜç");
  assert.deepEqual(sade(b), [[1000, 2000, "Bir"], [3500, 4250, "İki"], [5000, 6000, "Üç"]]);
  assert.ok(b.duzen.numara > 0 && b.duzen.bosluk > 0 && b.duzen.zaman > 0);
});
test("yazının kendisi sayıysa numara sanılmaz", () => {
  assert.deepEqual(sade(coz("1\n00:00:01,000 --> 00:00:02,000\n1984\n\n2\n00:00:03,000 --> 00:00:04,000\n42")), [[1000, 2000, "1984"], [3000, 4000, "42"]]);
});
test("ters zaman, karışık sıra ve boş satır", () => {
  const b = coz("1\n00:00:09,000 --> 00:00:08,000\nTers zamanlı satır\n\n2\n00:00:01,000 --> 00:00:02,000\nÖnce gelmeli\n\n3\n00:00:12,000 --> 00:00:13,000\n\n");
  assert.deepEqual(b.satirlar.map((s) => s.bas), [1000, 9000, 12000]);
  assert.ok(b.satirlar[1].son > 9000);
  assert.deepEqual([b.duzen.ters, b.duzen.sira, b.duzen.bos], [1, 1, 1]);
});
test("ortasında boş satır olan yazı parçalanmaz", () => {
  assert.equal(coz("1\n00:00:01,000 --> 00:00:02,000\nBir\n\niki\n\n2\n00:00:03,000 --> 00:00:04,000\nÜç").satirlar[0].metin, "Bir\niki");
});
test("VTT okunur: başlık, not, ayar ve konuşmacı etiketi atılır", () => {
  const b = coz("WEBVTT - örnek\n\nNOTE bu bir not\niki satır\n\nSTYLE\n::cue { color: red }\n\ngiris\n00:01.000 --> 00:02.000 line:5% align:center\n<v Ayşe>Selam <c.sari>sana</c>\n\n01:00:03.000 --> 01:00:04.000\n<i>Uzakta</i>");
  assert.equal(b.tur, "vtt");
  assert.deepEqual(sade(b), [[1000, 2000, "{\\an8}Selam sana"], [3603000, 3604000, "<i>Uzakta</i>"]]);
});
test("ASS okunur: sıra, virgül, italik, çizim komutu", () => {
  const b = coz("[Script Info]\nTitle: x\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:05.00,0:00:06.50,D,,0,0,0,,Evet, {\\b1}geldim{\\b0}\\Nşimdi\nDialogue: 0,0:00:01.00,0:00:02.00,D,,0,0,0,,{\\an8\\fs20}{\\i1}Yukarıda\nDialogue: 0,0:00:03.00,0:00:04.00,D,,0,0,0,,{\\p1}m 0 0 l 5 5");
  assert.deepEqual(sade(b), [[1000, 2000, "{\\an8}<i>Yukarıda</i>"], [5000, 6500, "Evet, geldim\nşimdi"]]);
});
test("altyazı olmayan dosya anlaşılır hata verir", () => {
  assert.throws(() => coz("Bu bir alışveriş listesi"), AltyaziHatasi);
  assert.throws(() => coz("{10}{50}Merhaba"), /MicroDVD/);
  assert.throws(() => coz(""), AltyaziHatasi);
});
test("VTT yazarken renk kodu gider, & ve < kaçırılır, üstteki yazı üstte kalır", () => {
  const m = vttYaz([{ bas: 0, son: 1000, metin: "{\\an8}<font color=\"red\">A & B</font> <i>c</i> 3 < 5" }]);
  assert.equal(m, "WEBVTT\n\n00:00:00.000 --> 00:00:01.000 line:5%\nA &amp; B <i>c</i> 3 &lt; 5\n");
});

test("zaman yazımı", () => {
  assert.equal(yazSrt(3723004), "01:02:03,004");
  assert.equal(yazSrt(-5), "00:00:00,000");
  assert.equal(kisaYaz(83449), "01:23,4");
  assert.equal(kisaYaz(3599960), "1:00:00,0");
  assert.equal(cozZaman("00:01:02,5"), 62500);
  assert.equal(kaymaYaz(-2400), "−2,4");
  assert.equal(kaymaYaz(1250), "+1,25");
});
test("elle yazılan süre ve kayma", () => {
  for (const [y, ms] of [["83,4", 83400], ["1:23,4", 83400], ["00:01:23,400", 83400], ["1.02.03", 3723000], [" 0:05 ", 5000]]) assert.equal(elleZaman(y), ms, y);
  for (const y of ["", "abc", "1:75", "-5", "1:2:3:4", "12:"]) assert.equal(elleZaman(y), null, y);
  for (const [y, ms] of [["-2,4", -2400], ["−2.4 sn", -2400], ["+1", 1000], ["0", 0], ["3 saniye", 3000]]) assert.equal(elleKayma(y), ms, y);
  for (const y of ["", "iki", "2,4,5", "--2", "1e5"]) assert.equal(elleKayma(y), null, y);
});
