import { coz } from "./cekirdek/coz.js";
import { AYARLAR, duzelt, geri, HIZLAR, hizAdi, ileri, kaynaklar, muayene, noktadan, YENI_DURUM } from "./cekirdek/duzelt.js";
import { enUzunSatir } from "./cekirdek/bol.js";
import { filmEsle } from "./cekirdek/eslestir.js";
import { KODLAMALAR, kodla, oku } from "./cekirdek/kodlama.js";
import { srtYaz, uzantisiz, vttYaz } from "./cekirdek/yaz.js";
import { elleKayma, elleZaman, kaymaYaz, kisaYaz, yazSrt } from "./cekirdek/zaman.js";
import { rarMi, zipMi, zipOku, zipYaz } from "./cekirdek/zip.js";
import { Liste, siralar, SUZGECLER } from "./liste.js";
import { ORNEK_AD, ornekSrt } from "./ornek.js";
import { Perde } from "./perde.js";
import { Serit } from "./serit.js";

const $ = (id) => document.getElementById(id);
const oge = (ad, ozellik = {}, ...icerik) => { const e = Object.assign(document.createElement(ad), ozellik); e.append(...icerik); return e; };
const FILM = /\.(mp4|m4v|mkv|webm|mov|ogv|avi|ts|m2ts|wmv|mpe?g)$/i, ALTYAZI = /\.(srt|vtt|ass|ssa|txt)$/i;
const ARA = 40;

/* ---- Saklanan ayarlar (dosyalar saklanmaz) ---- */
const SAKLI = "altyazidoktor";
let ayar = { ...AYARLAR, ciktiKodlama: "utf-8", ciktiTur: ".srt", filmAdi: false, tema: null };
try { ayar = { ...ayar, ...JSON.parse(localStorage.getItem(SAKLI) ?? "{}") }; } catch { /* bozuksa baştan */ }
if (!(ayar.enCok >= 20 && ayar.enCok <= 80)) ayar.enCok = AYARLAR.enCok;
const ayarla = (yeni) => { ayar = { ...ayar, ...yeni }; try { localStorage.setItem(SAKLI, JSON.stringify(ayar)); } catch { /* gizli pencere */ } };

/* ---- Durum ---- */
const dosyalar = [];
let acik = null, suzgec = "hepsi", sayac = 0, tumSira = [];

/* ---- Bildirim ---- */
let bildirimZaman = 0;
function bildir(metin, dugme = null, is = null) {
  const [yazi, d] = $("bildirim").children;
  yazi.textContent = metin;
  d.hidden = !dugme; d.textContent = dugme ?? ""; d.onclick = () => { $("bildirim").classList.remove("acik"); is?.(); };
  $("bildirim").classList.add("acik");
  clearTimeout(bildirimZaman);
  bildirimZaman = setTimeout(() => $("bildirim").classList.remove("acik"), dugme ? 8000 : 5000);
}

/* ---- Sunucu: .bat üstüne bırakılan dosyalar buradan gelir ---- */
const anahtar = document.querySelector("meta[name=anahtar]").content;
const istek = async (yol, secenek = {}) => {
  let y;
  try { y = await fetch(yol, { ...secenek, headers: { "X-Anahtar": anahtar } }); } catch { throw new Error("AltyazıDoktor penceresi kapanmış. baslat.bat dosyasını yeniden aç."); }
  if (!y.ok) throw new Error((await y.json().catch(() => null))?.hata ?? "Bir sorun çıktı");
  return y;
};

/* ---- Dosya açma ---- */
function altyaziEkle(ad, bayt, ek = {}) {
  const okunan = oku(bayt);
  const belge = coz(okunan.metin);
  const d = { kimlik: ++sayac, ad, bayt, no: null, film: null, ornek: false, ...ek, ...okunan, bulunan: okunan.kodlama, belge, durum: YENI_DURUM, gecmis: [], sonraki: [], kayitli: YENI_DURUM, an: 0 };
  delete d.metin;
  dosyalar.push(d);
  return d;
}

async function dosyalariAc(gelen) {
  const eklenen = [], sorun = [], filmler = [];
  for (const f of gelen) {
    try {
      if (FILM.test(f.name) || f.type.startsWith("video/")) { filmler.push(f); continue; }
      if (f.size > 30 * 1024 * 1024) throw new Error("altyazı olamayacak kadar büyük");
      const bayt = new Uint8Array(await f.arrayBuffer());
      if (rarMi(bayt)) throw new Error("RAR dosyasını açamıyorum. İçindeki altyazıyı çıkarıp onu bırak");
      if (zipMi(bayt)) {
        const ic = await zipOku(bayt, (ad) => ALTYAZI.test(ad) && !/^(readme|oku|beni|info)/i.test(ad));
        if (!ic.length) throw new Error("ZIP içinde altyazı yok");
        for (const i of ic) { try { eklenen.push(altyaziEkle(i.ad, i.bayt)); } catch (h) { if (!/\.txt$/i.test(i.ad)) sorun.push(`${i.ad}: ${h.message}`); } }
        continue;
      }
      if (!bayt.length) throw new Error("dosya boş");
      eklenen.push(altyaziEkle(f.name, bayt));
    } catch (h) { sorun.push(`${f.name}: ${h.message}`); }
  }
  if (eklenen.length) for (const d of dosyalar.filter((x) => x.ornek)) kapat(d, false);
  const hedefler = eklenen.length ? eklenen : dosyalar.filter((d) => !d.ornek);
  for (const f of filmler) {
    const es = hedefler.filter((d) => filmEsle(d.ad, [f.name]));
    const kime = es.length ? es : filmler.length === 1 && hedefler.length ? [eklenen[0] ?? (acik?.ornek ? null : acik)].filter(Boolean) : [];
    if (kime.length) { const adres = URL.createObjectURL(f); kime.forEach((d) => { d.film = { ad: f.name, adres }; }); }
    else sorun.push(hedefler.length ? `${f.name}: hangi altyazının filmi olduğunu adından bulamadım` : "Önce altyazıyı aç, filmi sonra ekle.");
  }
  if (eklenen.length) sec(eklenen[0]);
  else if (filmler.length && acik) sec(acik);
  if (sorun.length) bildir(sorun.length > 1 ? `${sorun[0]} (ve ${sorun.length - 1} sorun daha)` : sorun[0]);
  else if (eklenen.length > 1) bildir(`${eklenen.length} altyazı açıldı.`);
}

async function ornekAc() {
  const bayt = new TextEncoder().encode(ornekSrt(yazSrt));
  sec(altyaziEkle(ORNEK_AD, bayt, { ornek: true }));
}

function kapat(d, sonraSec = true) {
  const yer = dosyalar.indexOf(d);
  if (yer < 0) return;
  dosyalar.splice(yer, 1);
  if (d.film?.adres.startsWith("blob:") && !dosyalar.some((x) => x.film?.adres === d.film.adres)) URL.revokeObjectURL(d.film.adres);
  if (acik === d) { acik = null; perde.filmKoy("yok"); }
  if (sonraSec) { if (dosyalar.length) sec(acik ?? dosyalar[Math.min(yer, dosyalar.length - 1)]); else basaDon(); }
}
const degisti = (d) => !d.ornek && d.durum !== d.kayitli && d.gecmis.length > 0;
function kapatSor(d) {
  if (degisti(d) && !confirm(`“${d.ad}” üzerinde yaptıkların kaydedilmedi. Yine de kapatayım mı?`)) return;
  kapat(d);
}

function basaDon() {
  acik = null;
  document.body.classList.add("bos");
  $("giris").hidden = false; $("atolye").hidden = true; $("kasetler").hidden = true;
  $("ornekle").focus();
}

function sec(d) {
  const ilkAcilis = !acik;
  if (acik) acik.an = perde.an;
  acik = d;
  liste.acik = null;
  document.body.classList.remove("bos");
  $("giris").hidden = true; $("atolye").hidden = false;
  perde.filmKoy(d.ornek ? "ornek" : d.film ? "video" : "yok", d.film?.adres);
  if (d.an) perde.git(d.an);
  $("ornekBant").hidden = !d.ornek;
  $("ara").value = ""; suzgec = "hepsi";
  $("kodlama").value = d.kodlama;
  kasetleriCiz();
  yenile();
  if (!d.an && !d.ornek) perde.git(Math.max(0, d.belge.satirlar[0].bas - 1500));
  if (ilkAcilis) { $("sahne").classList.add("aciliyor"); setTimeout(() => $("sahne").classList.remove("aciliyor"), 1100); window.scrollTo(0, 0); }
}

function kasetleriCiz() {
  $("kasetler").hidden = dosyalar.length < 2;
  $("kasetler").replaceChildren(...dosyalar.map((d) => {
    const s = oge("button", { className: "kaset-ad", textContent: d.ad, onclick: () => sec(d) });
    if (d === acik) s.setAttribute("aria-current", "true");
    const k = oge("button", { className: "simge", innerHTML: '<svg><use href="#i-carpi"/></svg>', onclick: () => kapatSor(d) });
    k.setAttribute("aria-label", `${d.ad} dosyasını kapat`);
    return oge("div", { className: "kaset" }, s, k);
  }));
  $("kasetler").querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/* ---- Değişiklik ve geri alma ---- */
let sonGrup = "", sonAn = 0;
function degistir(yeni, grup = "") {
  const simdi = Date.now();
  if (!grup || grup !== sonGrup || simdi - sonAn > 1200) { acik.gecmis.push(acik.durum); if (acik.gecmis.length > 200) acik.gecmis.shift(); }
  sonGrup = grup; sonAn = simdi;
  acik.sonraki = [];
  acik.durum = { ...acik.durum, ...yeni };
  yenile();
}
function geriAl() { if (!acik?.gecmis.length) return; liste.acik = null; acik.sonraki.push(acik.durum); acik.durum = acik.gecmis.pop(); sonGrup = ""; yenile(); }
function yinele() { if (!acik?.sonraki.length) return; liste.acik = null; acik.gecmis.push(acik.durum); acik.durum = acik.sonraki.pop(); sonGrup = ""; yenile(); }

/* ---- Her şeyi yeniden hesapla ---- */
const sonucBul = (d) => duzelt(d.belge, d.durum, ayar);

function hesapla() {
  const d = acik;
  d.sonuc = sonucBul(d);
  const yeni = d.sonuc.satirlar;
  d.eski ??= d.belge.satirlar.map((s, i, t) => ({ ...s, biner: i > 0 && s.bas < t[i - 1].son }));
  const dertli = yeni.filter((s, i) => s.hizli || (i > 0 && s.bas < yeni[i - 1].son) || enUzunSatir(s.metin) > ayar.enCok).map((s) => s.bas);
  perde.altyaziKoy(d.eski, yeni);
  serit.veri = { ...serit.veri, an: perde.an, sure: perde.sure, eski: d.eski, yeni, dertli };
  serit.ciz(); serit.haritaCiz();
  esitlemeyiYaz();
}

function yenile() {
  if (!acik) return;
  hesapla();
  tumSira = siralar(acik.belge, acik.durum, acik.sonuc, acik.belge.satirlar);
  receteyiYaz(); kaydetiYaz(); listeyiYaz();
  $("geriAl").disabled = !acik.gecmis.length; $("yinele").disabled = !acik.sonraki.length;
}

/* ---- Muayene ---- */
const TEDAVI = [
  ["harf", "Bozuk harf", () => "þ ð ý yerine ş ğ ı yazılır"],
  ["cakisma", "Üst üste binen", () => "Önceki, sonraki başlamadan biter"],
  ["uzun", "Uzun satır", () => "Anlamlı yerinden ikiye bölünür"],
  ["kisa", "Okunmadan geçen", () => "Boşluk varsa ekranda biraz daha kalır"],
  ["reklam", "Reklam", () => "Site adresi geçen satır çıkar, çevirmen adı kalır"],
  ["isitme", "Ses betimlemesi", () => "[Kapı çalar] gibi yazılar çıkar"],
  ["etiket", "Renk ve biçim kodu", () => "Bazı televizyonlar <i> gibi kodları yazı diye gösterir"],
];
function receteyiYaz() {
  const b = (acik.bulgu ??= {})[ayar.enCok] ??= muayene(acik.belge, ayar.enCok);
  const dert = b.harf + b.cakisma + b.uzun + b.kisa + b.duzen + b.kayip;
  $("receteOzet").textContent = `${acik.belge.satirlar.length} satıra baktım. ${dert ? "Açık olanlar onarıldı." : "Onarılacak bir şey yok, yalnızca kayma varsa düzelt."}`;
  if (!$("bulgular").children.length) {
    $("bulgular").append(...TEDAVI.map(([ad, baslik]) => {
      const kutu = oge("input", { type: "checkbox", name: ad, onchange: () => { ayarla({ [ad]: kutu.checked }); yenile(); } });
      kutu.setAttribute("role", "switch");
      const li = oge("li", {}, oge("label", {}, kutu, oge("span", { className: "bulgu" }, oge("b", { textContent: baslik }), oge("small")), oge("span", { className: "sayi" })));
      li.dataset.ad = ad;
      if (ad === "uzun") {
        const s = oge("input", { type: "number", min: 20, max: 80, id: "enCok" });
        s.addEventListener("change", () => { const n = Math.round(Number(s.value)); if (n >= 20 && n <= 80) { ayarla({ enCok: n }); yenile(); } else { bildir("Satır uzunluğu 20 ile 80 harf arasında olmalı."); s.value = ayar.enCok; } });
        li.append(oge("label", { className: "en-cok" }, "Satırda en çok ", s, " harf"));
      }
      return li;
    }), oge("li", { className: "duzen" }, oge("span", { className: "bulgu" }, oge("b", { textContent: "Dosya düzeni" }), oge("small", { textContent: "Numara, sıra, boş satır, zaman yazımı. Hep onarılır" })), oge("span", { className: "sayi" })));
  }
  for (const [ad, , not] of TEDAVI) {
    const li = $("bulgular").querySelector(`[data-ad=${ad}]`);
    li.querySelector("input").checked = ayar[ad];
    li.querySelector("small").textContent = not();
    li.querySelector(".sayi").textContent = b[ad] || "yok";
    li.classList.toggle("temiz", !b[ad]);
    li.classList.toggle("onarildi", !!b[ad] && ayar[ad]);
  }
  $("enCok").value = ayar.enCok;
  const duzen = $("bulgular").querySelector(".duzen");
  duzen.querySelector(".sayi").textContent = b.duzen || "yok";
  duzen.classList.toggle("temiz", !b.duzen); duzen.classList.toggle("onarildi", !!b.duzen);
}

/* ---- Eşitleme ---- */
const ilkBas = () => acik.belge.satirlar[0].bas;
const gorunenKayma = (d = acik.durum) => Math.round(ilkBas() * d.oran + d.kayma - ilkBas());
const saniye = (ms) => kaymaYaz(Math.abs(ms)).replace("+", "");
function kaymaVer(ms, grup = "kayma") {
  const fark = ms - gorunenKayma();
  if (!fark) { esitlemeyiYaz(); return; }
  degistir({ kayma: acik.durum.kayma + fark, noktalar: acik.durum.noktalar.map((n) => ({ ...n, filmde: n.filmde + fark })) }, grup);
}
function esitlemeyiYaz() {
  const { durum: d, belge } = acik, k = gorunenKayma(), son = belge.satirlar.at(-1).bas, sonK = Math.round(son * d.oran + d.kayma - son);
  if (document.activeElement !== $("kayma")) $("kayma").value = kaymaYaz(k) || "0,0";
  const kaydi = (ms) => (ms < 0 ? `${saniye(ms)} saniye öne çekildi` : ms > 0 ? `${saniye(ms)} saniye geciktirildi` : "yerinde kaldı");
  $("esitDurum").textContent = d.oran !== 1
    ? `Hız farkı düzeltildi${hizAdi(d.oran) ? ` (${hizAdi(d.oran)})` : ""}. Baştaki satır ${kaydi(k)}, sondaki ${kaydi(sonK)}.`
    : k ? `Altyazı ${kaydi(k)}.` : "Yazı geç geliyorsa sarı şeridi tutup sola çek ya da düğmelere bas.";
  const parca = d.noktalar.map((n, i) => {
    const s = kaynaklar(belge, { ...d, silinen: [], katilan: [] }).find((x) => x.id === n.id);
    const sil = oge("button", { className: "simge", innerHTML: '<svg><use href="#i-carpi"/></svg>', onclick: () => noktaKoy(d.noktalar.filter((x) => x !== n)) });
    sil.setAttribute("aria-label", `${i + 1}. noktayı kaldır`);
    return oge("span", { className: "nokta" }, oge("b", { textContent: kisaYaz(n.filmde) }), oge("span", { textContent: `“${(s?.metin ?? "").replace(/<[^>]+>|\{[^}]*\}/g, "").replace(/\s+/g, " ")}”` }), sil);
  });
  if (d.noktalar.length === 1) parca.push(oge("p", { className: "ipucu", textContent: "Sonlara doğru yine kayıyorsa oraya git, bir cümle daha seç. İki nokta hız farkını da düzeltir." }));
  if (!d.noktalar.length) {
    const s = oge("select", { id: "hiz", onchange: () => { const o = Number(s.value); degistir({ oran: o, kayma: Math.round(ileri(d, ilkBas()) - ilkBas() * o) }); } },
      oge("option", { value: 1, textContent: "Yok" }), ...HIZLAR.map(([ad, o]) => oge("option", { value: o, textContent: ad })));
    s.value = String(HIZLAR.find(([, o]) => Math.abs(o - d.oran) < 1e-9)?.[1] ?? 1);
    const hazirKutu = $("noktalar").querySelector("details");
    parca.push(oge("details", { open: hazirKutu?.open ?? d.oran !== 1 }, oge("summary", { textContent: "Başta doğru, sonlara doğru kayıyor" }),
      oge("p", { className: "ipucu", textContent: "Altyazı filmin başka hızdaki bir kopyası için yazılmış. Biri başta biri sonda iki cümle seçersen farkı kendim bulurum. Farkı biliyorsan buradan ver:" }),
      oge("label", { className: "alan yan-yana" }, "Hız farkı ", s)));
  }
  if (!$("noktalar").contains(document.activeElement) || document.activeElement.tagName !== "SELECT") $("noktalar").replaceChildren(...parca);
}
function noktaKoy(noktalar) {
  const s = noktadan(noktalar, noktalar.length > 1 ? acik.durum : { ...acik.durum, oran: 1 });
  if (s.hata) return s.hata;
  degistir({ noktalar, kayma: s.kayma, oran: s.oran });
  return null;
}
/** Satırı "şu an söyleniyor" diye işaretler. Üçüncü nokta, kendine yakın olanın yerine geçer. */
function noktaEkle(id, filmde) {
  const s = kaynaklar(acik.belge, acik.durum).find((x) => x.id === id);
  if (!s) return "Bu satır artık yok.";
  let n = acik.durum.noktalar.filter((x) => x.id !== id);
  if (n.length === 1 && Math.abs(n[0].bas - s.bas) < 60000) n = []; // aynı yerdeyse düzeltme sayılır
  if (n.length === 2) n = [Math.abs(n[0].bas - s.bas) > Math.abs(n[1].bas - s.bas) ? n[0] : n[1]];
  const hata = noktaKoy([...n, { id, bas: s.bas, filmde: Math.round(filmde) }]);
  if (!hata) bildir(n.length ? "İki noktadan eşitledim." : $("esitDurum").textContent, "Geri al", geriAl);
  return hata;
}

function noktaPenceresi() {
  perde.dur();
  const p = $("noktaPencere"), zaman = $("noktaZaman");
  zaman.value = kisaYaz(perde.an); $("noktaAra").value = ""; $("noktaHata").textContent = ""; $("noktaZamanHata").textContent = "";
  const cizListe = () => {
    const an = elleZaman(zaman.value) ?? perde.an, ara = $("noktaAra").value.toLocaleLowerCase("tr").trim();
    const aday = acik.sonuc.satirlar.filter((s) => !s.parca && (!ara || s.metin.replace(/\n/g, " ").toLocaleLowerCase("tr").includes(ara)))
      .map((s) => ({ s, uzak: Math.abs(s.bas - an) })).sort((a, b) => a.uzak - b.uzak).slice(0, 30).sort((a, b) => a.s.bas - b.s.bas);
    $("noktaListe").replaceChildren(...aday.map(({ s }) => {
      const d = oge("button", { type: "button", onclick: () => {
        const t = elleZaman(zaman.value);
        $("noktaZamanHata").textContent = t == null ? "Süreyi 1:23,4 ya da 00:01:23 gibi yaz." : "";
        if (t == null) { zaman.focus(); return; }
        const hata = noktaEkle(s.kaynak[0], t);
        if (hata) $("noktaHata").textContent = hata; else p.close();
      } }, oge("time", { textContent: kisaYaz(s.bas) }), oge("span", { textContent: s.metin.replace(/<[^>]+>|\{[^}]*\}/g, "").replace(/\n/g, " ") }));
      return oge("li", {}, d);
    }));
    if (!aday.length) $("noktaListe").append(oge("li", { className: "soluk", textContent: "Böyle bir satır yok." }));
    else if (!ara) { const yakin = aday.reduce((a, b) => (a.uzak < b.uzak ? a : b)); $("noktaListe").children[aday.indexOf(yakin)].scrollIntoView({ block: "center" }); }
  };
  $("noktaAra").oninput = cizListe; zaman.oninput = cizListe;
  p.showModal();
  cizListe();
  $("noktaAra").focus();
}

/* ---- Kaydetme ---- */
const ciktiGovde = (d, sonuc) => kodla(ayar.ciktiTur === ".vtt" ? vttYaz(sonuc.satirlar) : srtYaz(sonuc.satirlar), ayar.ciktiTur === ".vtt" ? "utf-8" : ayar.ciktiKodlama);
const filmAdiyla = (d) => ayar.filmAdi && d.film;
const ciktiAdi = (d) => (filmAdiyla(d) ? d.film.ad.replace(/\.[^.]+$/, "") : `${uzantisiz(d.ad).replace(/\.duzeltilmis(-\d+)?$/, "")}.duzeltilmis`) + ayar.ciktiTur;

function kaydetiYaz() {
  const d = acik, { satirlar, cikan, kalan } = d.sonuc, diskte = d.no != null;
  $("yeniAd").textContent = ciktiAdi(d);
  $("filmAdiKutu").hidden = !d.film; $("filmAdi").checked = ayar.filmAdi;
  $("filmAdiNot").textContent = diskte ? "Oynatıcı ve televizyon kendisi bulur. Eskisi silinmez, sonuna .yedek eklenir." : "Oynatıcı ve televizyon kendisi bulur.";
  $("ciktiKodlama").value = ayar.ciktiKodlama; $("ciktiTur").value = ayar.ciktiTur;
  $("ciktiKodlama").disabled = ayar.ciktiTur === ".vtt";
  $("yaninaKaydet").hidden = !diskte;
  $("indir").classList.toggle("sari", !diskte); $("indir").classList.toggle("buyuk", !diskte);
  $("zipIndir").hidden = dosyalar.length < 2;
  const bos = !satirlar.length;
  for (const id of ["indir", "yaninaKaydet"]) $(id).disabled = bos;
  const not = [], ekle = (metin, gor) => not.push([metin, gor]);
  if (bos) ekle("Kaydedilecek satır kalmadı.");
  const kayip = tumSira.filter((r) => r.kayip).length, tasan = cikan.filter((c) => c.neden === "tasti").length;
  if (tasan) ekle(`${tasan} satır filmin başından önceye düştü, kaydedilmeyecek.`, "cikan");
  if (kayip) ekle(`${kayip} satırda harf yerine ? yazılmış. Asıl harf dosyada yok, elle düzelt.`, "kayip");
  if (kalan.hizli) ekle(`${kalan.hizli} satır hâlâ hızlı geçiyor, uzatacak boşluk yok.`, "hizli");
  if (d.karisik) ekle("Dosyanın bir kısmı başka kodlamayla yazılmış, satır satır okudum.");
  if (!bos && ayar.ciktiKodlama !== "utf-8" && ayar.ciktiTur === ".srt") {
    const { eksik } = ciktiGovde(d, d.sonuc);
    if (eksik.length) ekle(`Windows-1254'te olmayan karakterler sadeleşecek: ${eksik.slice(0, 8).join(" ")}`);
  }
  $("kalanlar").replaceChildren(...not.map(([m, gor]) => oge("li", {}, m, ...(gor ? [" ", oge("button", { className: "baglanti", textContent: "Göster", onclick: () => { suzgec = gor; $("ara").value = ""; listeyiYaz(); $("satirlar").closest("section").scrollIntoView({ behavior: "smooth" }); } })] : []))));
}

function indir(ad, bayt, tur) {
  const adres = URL.createObjectURL(new Blob([bayt], { type: tur }));
  oge("a", { href: adres, download: ad }).click();
  setTimeout(() => URL.revokeObjectURL(adres), 10000);
}
async function yaninaKaydet() {
  const d = acik, dugme = $("yaninaKaydet"), durum = d.durum;
  dugme.disabled = true;
  try {
    const y = await (await istek(`/api/kaydet/${d.no}?ad=${filmAdiyla(d) ? "film" : "yanina"}&uzanti=${ayar.ciktiTur}`, { method: "POST", body: ciktiGovde(d, d.sonuc).bayt })).json();
    d.kayitli = durum;
    bildir(`${y.ad} yazıldı.${y.yedek ? ` Eskisi ${y.yedek} oldu.` : ""}`);
  } catch (h) { bildir(h.message); } finally { dugme.disabled = !acik?.sonuc.satirlar.length; }
}
function hepsiniIndir() {
  const adlar = new Set(), cikti = [], bosKalan = [];
  for (const d of dosyalar) {
    const sonuc = sonucBul(d);
    if (!sonuc.satirlar.length) { bosKalan.push(d.ad); continue; }
    const tam = ciktiAdi(d);
    let ad = tam;
    for (let i = 2; adlar.has(ad.toLowerCase()); i++) ad = tam.replace(/(\.[^.]+)$/, `-${i}$1`);
    adlar.add(ad.toLowerCase());
    cikti.push({ ad, bayt: ciktiGovde(d, sonuc).bayt });
    d.kayitli = d.durum;
  }
  indir("altyazilar.duzeltilmis.zip", zipYaz(cikti), "application/zip");
  bildir(bosKalan.length ? `${cikti.length} altyazı indirildi. ${bosKalan[0]} boş kaldığı için yok.` : `${cikti.length} altyazı indirildi.`);
}

/* ---- Satır listesi ---- */
function listeyiYaz() {
  const sayi = Object.fromEntries(SUZGECLER.map(([ad, , uyar]) => [ad, tumSira.filter(uyar).length]));
  if (!sayi[suzgec]) suzgec = "hepsi";
  const odakta = $("suzgec").contains(document.activeElement);
  $("suzgec").replaceChildren(...SUZGECLER.filter(([ad]) => ad === "hepsi" || sayi[ad]).map(([ad, baslik]) => {
    const b = oge("button", { onclick: () => { suzgec = ad; listeyiYaz(); } }, `${baslik} `, oge("span", { textContent: sayi[ad] }));
    b.setAttribute("aria-pressed", String(ad === suzgec));
    return b;
  }));
  if (odakta) $("suzgec").querySelector("[aria-pressed=true]")?.focus();
  const ara = $("ara").value.toLocaleLowerCase("tr").trim(), uyar = SUZGECLER.find(([ad]) => ad === suzgec)[2];
  const gorunen = tumSira.filter((r) => r.id === liste.acik?.id || (uyar(r) && (!ara || [...r.eski, ...r.yeni].some((s) => s.metin.replace(/\n/g, " ").toLocaleLowerCase("tr").includes(ara)))));
  liste.goster(gorunen);
  $("bosListe").hidden = gorunen.length > 0;
  $("bosListe").textContent = ara ? `“${$("ara").value.trim()}” geçen satır yok.` : "Burada satır yok.";
  // Kapıdaki satır listede hangisiyse o işaretlenir
  suanBul(perde.an, true);
}
let suanId = null;
function suanBul(an, zorla = false) {
  const s = acik?.sonuc?.satirlar.find((x) => an >= x.bas && an < x.son);
  const id = s?.kaynak[0] ?? null;
  if (id !== suanId || zorla) { suanId = id; liste.suan(null); liste.suan(id); }
}

const liste = new Liste($("satirlar"), {
  git: (r) => { perde.git(r.yeni[0].bas); $("sahne").scrollIntoView({ block: "nearest", behavior: "smooth" }); },
  nokta: (r) => { const h = noktaEkle(r.kaynak[0], perde.an); if (h) bildir(h); },
  sil: (r) => {
    const eklenen = acik.durum.eklenen.some((e) => e.id === r.id);
    degistir(eklenen ? { eklenen: acik.durum.eklenen.filter((e) => e.id !== r.id) } : { silinen: [...acik.durum.silinen, ...r.kaynak] });
    bildir("Satır silindi.", "Geri al", geriAl);
  },
  getir: (r) => degistir({ silinen: acik.durum.silinen.filter((id) => id !== r.id) }),
  vazgec: () => { acik.durum = acik.gecmis.pop(); yenile(); $("satirEkle").focus(); },
  kaydet: (r, y) => {
    const d = acik.durum, id = r.kaynak[0], tumu = kaynaklar(acik.belge, d), s = tumu.find((x) => x.id === id);
    let bas = s.bas, son = r.kaynak.length > 1 ? Math.max(...r.kaynak.map((k) => tumu.find((x) => x.id === k)?.son ?? 0)) : s.son;
    let bolumler = d.bolumler;
    if (y.zamanDegisti) {
      bas = geri(d, y.bas, s.bas); son = geri(d, y.son, s.bas);
      if (y.sonrakiler && bas !== s.bas) { const fark = bas - s.bas; bolumler = [...bolumler, { bas: s.bas, fark }]; bas = s.bas; son -= fark; }
    }
    const yeni = { bas, son, metin: y.metin }, eklenen = d.eklenen.some((e) => e.id === id);
    degistir({
      bolumler,
      elle: eklenen ? d.elle : { ...d.elle, [id]: yeni },
      eklenen: eklenen ? d.eklenen.map((e) => (e.id === id ? { ...e, ...yeni } : e)) : d.eklenen,
      katilan: [...d.katilan, ...r.kaynak.slice(1)],
    });
    // vazgec ile geri alınmasın diye yeni eklenen satırın iki adımı tek adım sayılır
    if (eklenen && acik.gecmis.length > 1 && !acik.gecmis.at(-2).eklenen.some((e) => e.id === id)) acik.gecmis.pop();
  },
});

function satirEkle() {
  const d = acik.durum, satirlar = acik.sonuc.satirlar;
  let bas = Math.round(perde.an);
  for (const s of satirlar) if (bas >= s.bas && bas < s.son + ARA) bas = s.son + ARA;
  const sonraki = satirlar.find((s) => s.bas > bas);
  const son = Math.max(bas + 500, Math.min(bas + 2000, (sonraki?.bas ?? Infinity) - ARA));
  const yer = geri(d, bas, geri(d, bas, bas)), id = `y${Date.now()}`;
  perde.dur();
  suzgec = "hepsi"; $("ara").value = "";
  degistir({ eklenen: [...d.eklenen, { id, bas: yer, son: geri(d, son, yer), metin: "Yeni satır", elle: true }] });
  const r = tumSira.find((x) => x.kaynak.includes(id));
  liste.duzenle(r, true);
  $("satirlar").querySelector("textarea")?.select();
}

/* ---- Perde ve şerit ---- */
const perde = new Perde({
  olunca: (an) => {
    if (!acik?.sonuc) return;
    $("sayac").textContent = kisaYaz(an);
    serit.veri.an = an; serit.veri.sure = perde.sure;
    serit.ciz(); serit.haritaCiz();
    const h = $("harita");
    h.setAttribute("aria-valuemax", Math.round(perde.sure / 1000)); h.setAttribute("aria-valuenow", Math.round(an / 1000)); h.setAttribute("aria-valuetext", kisaYaz(an));
    suanBul(an);
    if (perde.sesYok && $("filmUyari").hidden) filmUyari("Tarayıcı bu filmin sesini çözemiyor (AC3 ya da DTS olabilir). Dudaklara bakarak ya da süreyi kendi oynatıcından okuyarak eşitleyebilirsin.");
  },
  durum: (oynuyor) => {
    $("oynat").setAttribute("aria-label", oynuyor ? "Durdur" : "Oynat");
    $("oynat").querySelector("use").setAttribute("href", oynuyor ? "#i-dur" : "#i-oynat");
  },
  uyari: filmUyari,
});
function filmUyari(m) { $("filmUyari").textContent = m ?? ""; $("filmUyari").hidden = !m; }

let cekilen = null;
const serit = new Serit($("serit"), $("harita"), {
  ses: (ms) => perde.sesSeviyesi(ms),
  git: (ms) => perde.git(ms),
  kaydir: (fark) => {
    cekilen ??= { once: acik.durum, bas: gorunenKayma() };
    acik.durum = { ...cekilen.once, kayma: cekilen.once.kayma + fark, noktalar: cekilen.once.noktalar.map((n) => ({ ...n, filmde: n.filmde + fark })) };
    hesapla();
  },
  birak: () => {
    if (!cekilen) return;
    acik.gecmis.push(cekilen.once); acik.sonraki = []; cekilen = null; sonGrup = "";
    yenile();
  },
});

/* ---- Düğmeler ---- */
$("oynat").onclick = () => perde.degistir();
$("sesDugme").onclick = () => {
  perde.sus(!perde.sessiz);
  $("sesDugme").setAttribute("aria-label", perde.sessiz ? "Sesi aç" : "Sesi kapat");
  $("sesDugme").querySelector("use").setAttribute("href", perde.sessiz ? "#i-sessiz" : "#i-ses");
};
$("tamEkran").onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else $("ekran").requestFullscreen?.(); };
$("ekran").addEventListener("click", (o) => { if (!o.target.closest("button")) perde.degistir(); });
$("gorunum").onchange = (o) => { perde.gorunum = o.target.value; perde.ciz(); };
document.querySelectorAll("[data-kay]").forEach((d) => { d.onclick = () => kaymaVer(gorunenKayma() + Number(d.dataset.kay)); });
$("kayma").addEventListener("change", () => {
  const ms = $("kayma").value.trim() ? elleKayma($("kayma").value) : 0;
  $("kayma").toggleAttribute("aria-invalid", ms == null);
  if (ms == null) { bildir("Kaymayı saniye olarak yaz, örneğin −2,4"); return; }
  kaymaVer(ms, "");
  $("kayma").value = kaymaYaz(gorunenKayma()) || "0,0";
});
$("kayma").addEventListener("keydown", (o) => { if (o.key === "Enter") o.target.blur(); });
$("kayma").addEventListener("focus", (o) => o.target.select());
$("noktaAc").onclick = noktaPenceresi;
$("noktaPencere").addEventListener("click", (o) => { if (o.target === $("noktaPencere")) $("noktaPencere").close(); });
$("noktaForm").addEventListener("keydown", (o) => { if (o.key === "Enter" && o.target.tagName === "INPUT") { o.preventDefault(); if ($("noktaListe").querySelectorAll("button").length === 1) $("noktaListe").querySelector("button").click(); } });
$("satirEkle").onclick = satirEkle;
$("geriAl").onclick = geriAl; $("yinele").onclick = yinele;
$("ara").oninput = listeyiYaz;
$("indir").onclick = () => { const d = acik; indir(ciktiAdi(d), ciktiGovde(d, d.sonuc).bayt, "application/octet-stream"); d.kayitli = d.durum; bildir(`${ciktiAdi(d)} indirildi.`); };
$("yaninaKaydet").onclick = yaninaKaydet;
$("zipIndir").onclick = hepsiniIndir;
$("filmAdi").onchange = () => { ayarla({ filmAdi: $("filmAdi").checked }); kaydetiYaz(); };
$("ciktiKodlama").onchange = () => { ayarla({ ciktiKodlama: $("ciktiKodlama").value }); kaydetiYaz(); };
$("ciktiTur").onchange = () => { ayarla({ ciktiTur: $("ciktiTur").value }); kaydetiYaz(); };
$("kodlama").append(...KODLAMALAR.map(([d, ad]) => oge("option", { value: d, textContent: ad })));
$("kodlama").onchange = () => {
  const d = acik, kodlama = $("kodlama").value;
  try {
    const okunan = oku(d.bayt, kodlama === d.bulunan ? null : kodlama);
    const belge = coz(okunan.metin);
    Object.assign(d, { kodlama, karisik: okunan.karisik, belge, bulgu: null, eski: null });
    yenile();
  } catch { bildir("Bu kodlamayla dosya okunmuyor, eskisine döndüm."); $("kodlama").value = d.kodlama; }
};

const isik = () => {
  const koyu = document.documentElement.dataset.tema === "koyu";
  $("isik").textContent = koyu ? "Işıkları yak" : "Işıkları söndür";
  $("isik").setAttribute("aria-pressed", String(koyu));
  document.querySelector("meta[name=color-scheme]").content = koyu ? "dark" : "light";
};
$("isik").onclick = () => {
  const tema = document.documentElement.dataset.tema === "koyu" ? "acik" : "koyu";
  document.documentElement.dataset.tema = tema;
  ayarla({ tema }); isik(); serit.temaDegisti();
};
isik();

/* ---- Dosya seçme, bırakma, yapıştırma ---- */
const dosyaIste = () => { $("girdi").value = ""; $("girdi").click(); };
$("girdi").onchange = () => dosyalariAc([...$("girdi").files]);
for (const id of ["dosyaAc", "secBuyuk", "filmAc"]) $(id).onclick = dosyaIste;
$("ornekle").onclick = ornekAc;
$("ornekKapat").onclick = () => kapat(acik);

async function birakilanlar(aktarim) {
  const girisler = [...aktarim.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!girisler.some((g) => g.isDirectory)) return [...aktarim.files];
  const cikti = [];
  const gez = async (g, derin) => {
    if (g.isFile) { cikti.push(await new Promise((t, h) => { g.file(t, h); })); return; }
    if (derin > 2) return;
    const okur = g.createReader();
    for (;;) { const p = await new Promise((t, h) => { okur.readEntries(t, h); }); if (!p.length) break; for (const x of p) await gez(x, derin + 1); }
  };
  for (const g of girisler) await gez(g, 0);
  const uygun = cikti.filter((f) => FILM.test(f.name) || /\.(srt|vtt|ass|ssa|zip)$/i.test(f.name));
  if (!uygun.length) throw new Error("Klasörde altyazı yok.");
  return uygun;
}
let ustunde = 0;
const dosyaVar = (o) => [...(o.dataTransfer?.types ?? [])].includes("Files");
addEventListener("dragenter", (o) => { if (dosyaVar(o)) { ustunde++; $("birak").hidden = false; } });
addEventListener("dragleave", (o) => { if (dosyaVar(o) && --ustunde <= 0) { ustunde = 0; $("birak").hidden = true; } });
addEventListener("dragover", (o) => { if (dosyaVar(o)) o.preventDefault(); });
addEventListener("drop", async (o) => {
  if (!dosyaVar(o)) return;
  o.preventDefault(); ustunde = 0; $("birak").hidden = true;
  try { await dosyalariAc(await birakilanlar(o.dataTransfer)); } catch (h) { bildir(h.message); }
});

/* ---- Klavye ---- */
addEventListener("keydown", (o) => {
  if (!acik || $("noktaPencere").open) return;
  const yaziyor = o.target.closest("input:not([type=checkbox],[type=radio]), textarea, select");
  if ((o.ctrlKey || o.metaKey) && !yaziyor && !o.altKey) {
    if (o.key.toLowerCase() === "z") { o.preventDefault(); if (o.shiftKey) yinele(); else geriAl(); }
    if (o.key.toLowerCase() === "y") { o.preventDefault(); yinele(); }
    return;
  }
  if (yaziyor || o.altKey || o.ctrlKey || o.metaKey) return;
  const yon = { ArrowLeft: -1, ArrowRight: 1 }[o.key];
  if (yon && !o.target.matches("[type=radio]")) { o.preventDefault(); if (o.shiftKey) kaymaVer(gorunenKayma() + yon * 100); else perde.git(perde.an + yon * 5000); }
  if (o.key === " " && !o.target.closest("button, a, summary, [type=checkbox], [type=radio]")) { o.preventDefault(); perde.degistir(); }
});
addEventListener("beforeunload", (o) => { if (dosyalar.some(degisti)) o.preventDefault(); });

/* ---- Açılış ---- */
function acilisYazisi() {
  const dogru = "Altyazını buraya bırak", h = $("acilis");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { h.textContent = dogru; return; }
  const bozuk = [...h.textContent], yerler = [...dogru].flatMap((x, i) => (x !== bozuk[i] ? [i] : []));
  h.replaceChildren(...bozuk.map((x) => oge("span", { textContent: x })));
  yerler.forEach((y, k) => setTimeout(() => { const s = h.children[y]; s.textContent = dogru[y]; s.className = "duzeldi"; }, 1100 + k * 320));
}

async function baslat() {
  await document.fonts.ready;
  let gelen = [];
  try { gelen = (await (await istek("/api/liste")).json()).altyazilar; } catch (h) { bildir(h.message); }
  const sorun = [];
  for (const a of gelen) {
    try {
      const bayt = new Uint8Array(await (await istek(`/api/altyazi/${a.no}`)).arrayBuffer());
      altyaziEkle(a.ad, bayt, { no: a.no, film: a.film && { ad: a.film.ad, adres: `/film/${a.film.no}?anahtar=${anahtar}` } });
    } catch (h) { sorun.push(`${a.ad}: ${h.message}`); }
  }
  if (dosyalar.length) sec(dosyalar[0]); else acilisYazisi();
  if (sorun.length) bildir(sorun[0]);
  document.body.dataset.hazir = "1";
}
baslat();
