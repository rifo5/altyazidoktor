import assert from "node:assert/strict";
import { test } from "node:test";
import { bol, enUzunSatir, etiketsiz } from "../web/cekirdek/bol.js";
import { coz } from "../web/cekirdek/coz.js";
import { AYARLAR, betimsiz, duzelt, geri, ileri, muayene, noktadan, reklamMi, YENI_DURUM } from "../web/cekirdek/duzelt.js";
import { ornekSrt } from "../web/ornek.js";
import { yazSrt } from "../web/cekirdek/zaman.js";

const belge = (...s) => ({ satirlar: s.map(([bas, son, metin], i) => ({ id: i + 1, bas, son, metin })), duzen: {} });
const sade = (r) => r.satirlar.map((s) => [s.bas, s.son, s.metin]);

test("kaydırma her satırı aynı kadar oynatır, asıl belge değişmez", () => {
  const b = belge([5000, 7000, "Bir"], [8000, 9000, "İki"]), once = JSON.stringify(b);
  assert.deepEqual(sade(duzelt(b, { kayma: -2400 })), [[2600, 4600, "Bir"], [5600, 6600, "İki"]]);
  assert.equal(JSON.stringify(b), once);
});
test("filmin başından önceye düşen satır çıkarılır, yarısı kalan sıfırdan başlar", () => {
  const r = duzelt(belge([1000, 2000, "Gider"], [2500, 4500, "Kalır biraz"], [9000, 10000, "Durur"]), { kayma: -3000 });
  assert.deepEqual(sade(r), [[0, 1500, "Kalır biraz"], [6000, 7000, "Durur"]]);
  assert.deepEqual(r.cikan, [{ id: 1, neden: "tasti" }]);
});
test("üst üste binen: önceki sonraki başlamadan biter", () => {
  assert.deepEqual(sade(duzelt(belge([1000, 5000, "Birinci satır"], [4000, 6000, "İkinci satır"]))), [[1000, 3960, "Birinci satır"], [4000, 6000, "İkinci satır"]]);
});
test("aynı anda başlayanlar birleşir, aynı yazı iki kez yazılmaz", () => {
  assert.deepEqual(sade(duzelt(belge([1000, 3000, "- Geldin mi?"], [1100, 3500, "- Geldim."], [8000, 9000, "Aynı"], [8000, 9500, "Aynı"]))), [[1000, 3500, "- Geldin mi?\n- Geldim."], [8000, 9500, "Aynı"]]);
});
test("yukarı yazılan tabela ile alttaki konuşma çakışma sayılmaz", () => {
  const b = belge([1000, 5000, "{\\an8}İSKELE"], [2000, 4000, "Vapur kalkıyor."]);
  assert.equal(muayene(b).cakisma, 0);
  assert.deepEqual(sade(duzelt(b)).map((s) => s[1]), [5000, 4000]);
});
test("düzeltmeden sonra çakışma ve uzun satır kalmaz (rastgele 400 dosya)", () => {
  let tohum = 7;
  const r = (n) => { tohum = (tohum * 1103515245 + 12345) % 2147483648; return tohum % n; };
  const soz = "ve ama şimdi martı simit iskele rüzgâr, çocuk. gidiyoruz çünkü bekliyorlardı! bir çok <i>vapur</i> İstanbul’da neden?".split(" ");
  for (let k = 0; k < 400; k++) {
    let t = r(5000);
    const s = Array.from({ length: 1 + r(12) }, () => { t += r(3000); return [t, t + 1 + r(9000), Array.from({ length: 1 + r(28) }, () => soz[r(soz.length)]).join(r(9) ? " " : "\n")]; });
    const b = belge(...s), d = duzelt(b, { kayma: r(4000) - 2000 });
    d.satirlar.forEach((x, i, h) => {
      assert.ok(x.son > x.bas && x.bas >= 0, "süre ters");
      if (i) assert.ok(x.bas >= h[i - 1].son, "çakışma kaldı");
      assert.ok(enUzunSatir(x.metin) <= 42, `uzun kaldı: ${x.metin}`);
    });
    // Hiçbir kelime kaybolmaz
    const harfler = (y) => etiketsiz(y).replace(/\s/g, "");
    const kalan = b.satirlar.filter((x) => !d.cikan.some((c) => c.id === x.id));
    const ayni = new Set(kalan.map((x) => harfler(x.metin)));
    if (ayni.size === kalan.length) assert.equal([...d.satirlar.map((x) => harfler(x.metin)).join("")].sort().join(""), [...kalan.map((x) => harfler(x.metin)).join("")].sort().join(""));
  }
});
test("uzun satır anlamlı yerinden bölünür", () => {
  assert.deepEqual(bol("Plan şu: sen soldan yaklaşıp bağırıyorsun, ben de o şaşırınca simidi kapıp kaçıyorum.", 42, 1), ["Plan şu: sen soldan yaklaşıp bağırıyorsun,\nben de o şaşırınca simidi kapıp kaçıyorum."]);
  assert.deepEqual(bol("Kısa satır", 42), ["Kısa satır"]);
});
test("iki satıra sığmayan ikiye ayrılır, italik iki parçada da durur", () => {
  const p = bol("<i>Rüzgâr değil, ağzını açtın, simit düştü. Sonra da bütün gün bana kızıp durdun, hatırlıyor musun?</i>", 42, 3);
  assert.equal(p.length, 2);
  p.forEach((x) => { assert.match(x, /^<i>[^<]*<\/i>$/s); assert.ok(enUzunSatir(x) <= 42 && x.split("\n").length <= 2); });
  assert.match(p[0], /düştü\.<\/i>$/);
});
test("süre yetmiyorsa altyazı ikiye ayrılmaz, konuşmacılar karışmaz", () => {
  const uzun = "Bu cümle iki satıra sığmayacak kadar uzun ama ekranda yalnızca bir saniye kalıyor, o yüzden ayrılmamalı.";
  assert.equal(duzelt(belge([0, 1200, uzun])).satirlar.length, 1);
  assert.equal(bol("- Geldin mi?\n- Geldim ama yolda o kadar çok trafik vardı ki neredeyse geri dönecektim.", 42, 1)[0].split("\n")[0], "- Geldin mi?");
});
test("tek kelimesi sınırdan uzun olan satır kaybolmaz", () => {
  const m = "Muvaffakiyetsizleştiricileştiriveremeyebileceklerimizdenmişsinizcesine bak";
  assert.equal(bol(m, 42, 3).join(" ").replace(/\n/g, " "), m);
});
test("okunmadan geçen satır boşluğa doğru uzar, sonrakine değmez", () => {
  const r = duzelt(belge([1000, 1200, "Hoş geldin!"], [1500, 3500, "Sen de."], [5000, 5100, "Güle güle git."]));
  assert.deepEqual(sade(r).map((s) => s[1]), [1460, 3500, 6000]);
  assert.equal(r.kalan.hizli, 1);
  assert.equal(duzelt(belge([1000, 1200, "Hoş geldin!"]), {}, { kisa: false }).satirlar[0].son, 1200);
});
test("reklam çıkar, çevirmen adı kalır", () => {
  assert.ok(reklamMi("Daha fazlası: www.ornek-site.example"));
  assert.ok(reklamMi("Support us and become VIP member"));
  assert.ok(!reklamMi("Çeviri: Örnek Çevirmen\nwww.ornek-site.example"));
  assert.ok(!reklamMi("Saat 5.30'da net bir cevap ver. Dur.biz gidelim."));
  const b = belge([0, 1500, "Selam sana"], [2000, 4000, "www.ornek-site.example"]);
  assert.equal(duzelt(b).satirlar.length, 2, "kapalıyken dokunmaz");
  assert.deepEqual(duzelt(b, {}, { reklam: true }).cikan, [{ id: 2, neden: "reklam" }]);
});
test("ses betimlemesi", () => {
  assert.equal(betimsiz("[Kapı çalar]\nKim o?"), "Kim o?");
  assert.equal(betimsiz("- (gülerek) Evet.\n- [iç çeker]"), "- Evet.");
  assert.equal(betimsiz("Yıl (1984) idi."), "Yıl (1984) idi.");
  assert.equal(betimsiz("♪ La la ♪"), "La la");
});
test("bir nokta kaydırır, iki nokta hızı da düzeltir", () => {
  assert.deepEqual(noktadan([{ id: 1, bas: 5000, filmde: 2600 }]), { oran: 1, kayma: -2400 });
  // 25 kare için yazılmış altyazı, 23,976 karelik film
  const o = 25 / 23.976, s = noktadan([{ bas: 60000, filmde: 60000 * o + 1500 }, { bas: 5400000, filmde: 5400000 * o + 1500 }]);
  assert.ok(Math.abs(s.oran - o) < 1e-6 && Math.abs(s.kayma - 1500) <= 1);
  assert.match(noktadan([{ bas: 1000, filmde: 2000 }, { bas: 9000, filmde: 9000 }]).hata, /yakın/);
  assert.match(noktadan([{ bas: 1000, filmde: 2000 }, { bas: 900000, filmde: 400000 }]).hata, /tutmuyor/);
});
test("ortadan sonrası ayrıca kayabilir, ileri ile geri birbirini tutar", () => {
  const d = { ...YENI_DURUM, kayma: -500, oran: 1.0427, bolumler: [{ bas: 5000, fark: 3000 }] };
  for (const bas of [0, 4999, 5000, 123456]) assert.ok(Math.abs(geri(d, ileri(d, bas), bas) - bas) < 1);
  assert.deepEqual(sade(duzelt(belge([1000, 2000, "Önce"], [5000, 6000, "Sonra"]), { bolumler: [{ bas: 5000, fark: 3000 }] })), [[1000, 2000, "Önce"], [8000, 9000, "Sonra"]]);
});
test("elle yazılana otomatik düzeltme dokunmaz", () => {
  const b = belge([0, 5000, "Þimdi"], [6000, 9000, "Dýþarý"]);
  const elle = "Bu satırı ben yazdım ve kırk iki harften uzun olmasını özellikle istedim";
  const r = duzelt(b, { elle: { 1: { bas: 0, son: 5000, metin: elle } }, silinen: [2], eklenen: [{ id: "y1", bas: 7000, son: 8000, metin: "Yeni", elle: true }] });
  assert.deepEqual(sade(r), [[0, 5000, elle], [7000, 8000, "Yeni"]]);
});
test("örnek dosyada her dertten bir tane var ve kaydırınca konuşmaya oturur", () => {
  const b = coz(ornekSrt(yazSrt)), m = muayene(b);
  assert.ok(m.harf > 40 && m.cakisma >= 2 && m.uzun >= 2 && m.kisa >= 1 && m.reklam === 1 && m.isitme === 1 && m.duzen >= 2);
  const r = duzelt(b, { kayma: -2400 }, { ...AYARLAR, reklam: true, isitme: true });
  assert.equal(r.satirlar[0].metin, "Şu çocuğun elindeki simidi gördün mü?");
  assert.equal(r.satirlar[0].bas, 3200);
  assert.doesNotMatch(r.satirlar.map((s) => s.metin).join(""), /[þðýÞÐÝ]|www|\[/);
});
test("3000 satırlık dosya yarım saniyeden kısa sürede düzelir", () => {
  const s = Array.from({ length: 3000 }, (_, i) => [i * 2500, i * 2500 + 2700, "Þu çocuðun elindeki simidi gördün mü, yoksa ben mi yanlýþ görüyorum acaba?"]);
  const b = belge(...s), an = performance.now();
  duzelt(b);
  assert.ok(performance.now() - an < 500);
});
