import assert from "node:assert/strict";
import { after, test } from "node:test";
import { bildirim, indir, kapat, metin, sayfaAc, srt, ver, yeniler } from "./yardim.mjs";

after(kapat);
const oku = (b) => new TextDecoder().decode(b);
const UC = srt(["00:00:02,000", "00:00:04,000", "Birinci satır burada."], ["00:00:05,000", "00:00:07,000", "İkinci satır burada."], ["00:00:09,000", "00:00:11,000", "Üçüncü satır burada."]);
const satir = (s, n) => s.locator("#satirlar > li").nth(n);

test("örnek: harfler onarılı, şeridi çekince kayar, eski ve yeni hal karşılaştırılır", async () => {
  const { s, sorunlar } = await sayfaAc();
  await s.click("#ornekle");
  assert.equal((await yeniler(s))[1], "Şu çocuğun elindeki simidi gördün mü?");
  const k = await s.locator("#serit").boundingBox();
  const olcek = Math.min(56, k.width / 18), y = k.y + k.height * 0.8, x = k.x + k.width * 0.8;
  await s.mouse.move(x, y);
  await s.mouse.down();
  await s.mouse.move(x - olcek * 1.2, y, { steps: 6 });
  await s.mouse.move(x - olcek * 2.4, y, { steps: 6 });
  await s.mouse.up();
  assert.equal(await s.inputValue("#kayma"), "−2,4");
  assert.equal(await metin(s, "#esitDurum"), "Altyazı 2,4 saniye öne çekildi.");
  await s.focus("#harita");
  await s.keyboard.press("ArrowRight"); // 5. saniyeye
  await s.click("#oynat");
  await s.waitForFunction(() => parseFloat(document.getElementById("sayac").textContent.slice(3).replace(",", ".")) > 5.8);
  await s.click("#oynat");
  assert.equal(await metin(s, "#yazi"), "Gördüm. Işıl ışıl, bol susamlı.");
  await s.click("text=Eski hali");
  assert.equal(await metin(s, "#yazi"), "Þu çocuðun elindeki simidi gördün mü?");
  await s.click("#geriAl");
  assert.equal(await s.inputValue("#kayma"), "0,0");
  await s.click("#yinele");
  assert.equal(await s.inputValue("#kayma"), "−2,4");
  await s.click("#ornekKapat");
  assert.ok(await s.isVisible("#ornekle"));
  assert.deepEqual(sorunlar, []);
});

test("satır ekle, düzenle, sil, geri al", async () => {
  const { s, sorunlar } = await sayfaAc();
  await ver(s, ["film.srt", UC]);
  // düzenle
  await satir(s, 1).locator("[data-is=duzenle]").click();
  await s.fill("[name=metin]", "Elle yazdığım <i>satır</i>\n\n");
  await s.click(".duzenle .sari");
  assert.equal((await yeniler(s))[1], "Elle yazdığım satır");
  // ekle: 2. satırın içindeyken istenirse onun bitişine konur
  await satir(s, 1).locator(".git").click();
  await s.click("#satirEkle");
  assert.equal(await s.inputValue("[name=bas]"), "00:00:07,040");
  await s.keyboard.type("Araya giren");
  await s.keyboard.press("Control+Enter");
  assert.deepEqual(await yeniler(s), ["Birinci satır burada.", "Elle yazdığım satır", "Araya giren", "Üçüncü satır burada."]);
  await s.click("#geriAl");
  assert.equal((await yeniler(s)).length, 3, "ekleme tek adımda geri alınır");
  await s.click("#yinele");
  // vazgeç: iz bırakmaz
  await s.click("#satirEkle");
  await s.keyboard.press("Escape");
  assert.equal((await yeniler(s)).length, 4);
  // sil, geri getir
  await satir(s, 0).locator("[data-is=sil]").click();
  assert.equal(await metin(s, "#satirlar > li:first-child .yeni"), "Sildin");
  assert.equal(oku((await indir(s, "#indir")).bayt), `\uFEFF${srt(["00:00:05,000", "00:00:07,000", "Elle yazdığım <i>satır</i>"], ["00:00:07,040", "00:00:08,960", "Araya giren"], ["00:00:09,000", "00:00:11,000", "Üçüncü satır burada."])}`.replace(/^\uFEFF/, ""));
  await s.click("text=Geri getir");
  assert.equal((await yeniler(s)).length, 4);
  await satir(s, 2).locator("[data-is=sil]").click();
  await s.keyboard.press("Control+z");
  assert.equal((await yeniler(s)).length, 4);
  assert.deepEqual(sorunlar, []);
});

test("yanlış bilgi girilince kaydedilmez ve nedeni söylenir", async () => {
  const { s, sorunlar } = await sayfaAc();
  await ver(s, ["film.srt", UC]);
  await satir(s, 0).locator("[data-is=duzenle]").click();
  const dene = async (alan, deger, beklenen) => {
    const eski = await s.inputValue(`[name=${alan}]`);
    await s.fill(`[name=${alan}]`, deger);
    await s.click(".duzenle .sari");
    assert.match(await metin(s, ".duzenle .hata"), beklenen);
    assert.equal(await s.evaluate(() => document.activeElement.name), alan);
    await s.fill(`[name=${alan}]`, eski);
  };
  await dene("metin", "   ", /boş kalamaz/);
  await dene("bas", "yarın", /Başlangıcı anlamadım/);
  await dene("son", "1:75", /Bitişi anlamadım/);
  await dene("son", "0:01", /başlangıçtan sonra/);
  await s.keyboard.press("Escape");
  assert.equal((await yeniler(s))[0], "Birinci satır burada.");
  // kayma
  await s.fill("#kayma", "iki buçuk");
  await s.keyboard.press("Enter");
  assert.match(await bildirim(s), /saniye olarak yaz/);
  await s.fill("#kayma", "-2.5 sn");
  await s.keyboard.press("Enter");
  assert.equal(await s.inputValue("#kayma"), "−2,5");
  // satır uzunluğu
  await s.fill("#enCok", "5");
  await s.keyboard.press("Tab");
  assert.match(await bildirim(s), /20 ile 80/);
  assert.equal(await s.inputValue("#enCok"), "42");
  // hepsi filmden önceye düşerse kaydedilmez
  await s.fill("#kayma", "-60");
  await s.keyboard.press("Enter");
  assert.ok(await s.isDisabled("#indir"));
  assert.match(await metin(s, "#kalanlar"), /satır kalmadı/);
  assert.deepEqual(sorunlar, []);
});

test("ortadan sonrası kaydırılabilir", async () => {
  const { s } = await sayfaAc();
  await ver(s, ["film.srt", UC]);
  await satir(s, 1).locator("[data-is=duzenle]").click();
  await s.fill("[name=bas]", "0:15"); await s.fill("[name=son]", "0:17,5");
  await s.check("[name=sonrakiler]");
  await s.click(".duzenle .sari");
  assert.deepEqual(await s.$$eval(".git", (g) => g.map((x) => x.textContent)), ["00:02,0", "00:15,0", "00:19,0"]);
});

test("film olmadan iki noktadan eşitleme: süre elle yazılır, hız farkı düzelir", async () => {
  const { s, sorunlar } = await sayfaAc();
  await ver(s, ["film.srt", srt(["00:00:10,000", "00:00:12,000", "Günaydın kaptan"], ["00:30:00,000", "00:30:02,000", "Ortadaki cümle"], ["01:00:10,000", "01:00:12,000", "Son vapur bu"])]);
  const nokta = async (sure, kelime) => {
    await s.click("#noktaAc");
    await s.fill("#noktaZaman", sure);
    await s.fill("#noktaAra", kelime);
    await s.keyboard.press("Enter");
  };
  await nokta("saat üç", "günaydın");
  assert.match(await metin(s, "#noktaZamanHata"), /Süreyi/);
  await s.fill("#noktaZaman", "0:12"); await s.click("#noktaListe button");
  assert.equal(await s.inputValue("#kayma"), "+2,0");
  await nokta("0:20:00", "son vapur");
  assert.match(await metin(s, "#noktaHata"), /tutmuyor/);
  await s.click("text=Vazgeç");
  await nokta("1:02:45,747", "son vapur"); // 3600 sn x 25/23,976 + 12
  assert.match(await metin(s, "#esitDurum"), /25 yerine 23,976.*2,0 saniye geciktirildi.*155,75 saniye geciktirildi/);
  await s.click("[aria-label='2. noktayı kaldır']");
  assert.equal(await metin(s, "#esitDurum"), "Altyazı 2,0 saniye geciktirildi.");
  assert.deepEqual(sorunlar, []);
});

test("ayarlar: her düzeltme tek tek kapanır ve hatırlanır", async () => {
  const { s } = await sayfaAc();
  await s.click("#ornekle");
  await s.uncheck("[name=harf]");
  assert.match((await yeniler(s))[1], /^Þu çocuðun/);
  await s.check("[name=reklam]"); await s.check("[name=isitme]");
  assert.match(await metin(s, "#suzgec"), /Çıkarılan\s*2/);
  await s.click("#suzgec >> text=Çıkarılan");
  assert.equal(await s.locator("#satirlar > li").count(), 2);
  await s.fill("#ara", "simit");
  assert.match(await metin(s, "#bosListe"), /“simit” geçen satır yok/);
  await s.reload();
  await s.waitForSelector("body[data-hazir]");
  await s.click("#ornekle");
  assert.equal(await s.isChecked("[name=harf]"), false);
  assert.equal(await s.isChecked("[name=reklam]"), true);
});
