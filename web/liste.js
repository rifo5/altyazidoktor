// Satır listesi: solda eski, sağda yeni hali. Düzenleme satırın içinde yapılır.
import { elleZaman, kisaYaz, yazSrt } from "./cekirdek/zaman.js";
import { yaziKoy } from "./perde.js";

const NEDEN = { harf: "harf", cakisma: "üst üste", uzun: "bölündü", kisa: "uzatıldı", isitme: "betimleme", etiket: "biçim", elle: "elle" };
const CIKAN = { reklam: "Reklam, çıkarıldı", isitme: "Yalnızca betimleme, çıkarıldı", bos: "Boş satır, çıkarıldı", tasti: "Filmin başından önceye düştü", sildin: "Sildin" };
export const SUZGECLER = [
  ["hepsi", "Hepsi", () => true],
  ["harf", "Harfi onarılan", (r) => r.neden.has("harf")],
  ["zaman", "Çakışan ve kısa", (r) => r.neden.has("cakisma") || r.neden.has("kisa")],
  ["uzun", "Bölünen", (r) => r.neden.has("uzun")],
  ["hizli", "Hâlâ hızlı", (r) => r.yeni.some((y) => y.hizli)],
  ["kayip", "Harfi kayıp", (r) => r.kayip],
  ["elle", "Elle değişen", (r) => r.neden.has("elle") || r.cikan === "sildin"],
  ["cikan", "Çıkarılan", (r) => !!r.cikan],
];

const oge = (ad, sinif, metin) => { const e = document.createElement(ad); if (sinif) e.className = sinif; if (metin != null) e.textContent = metin; return e; };
const simge = (ad, etiket) => {
  const d = oge("button", "simge");
  d.setAttribute("aria-label", etiket); d.title = etiket;
  d.innerHTML = `<svg><use href="#i-${ad}"/></svg>`;
  return d;
};

/** İki metnin ortak harflerini bulur, değişenleri <mark> ile işaretler. */
export function farkKoy(hedef, metin, oteki) {
  const a = [...metin], b = [...oteki];
  if (a.length > 400 || b.length > 400) { yaziKoy(hedef, metin); return; }
  const ayni = (x, y) => x === y || (/\s/.test(x) && /\s/.test(y));
  // Harf harfe değişmişse (þ -> ş) uzunluk aynıdır, sırayla bakmak yeter. Değilse en uzun ortak dizi aranır.
  const esit = a.length === b.length && a.reduce((n, x, i) => n + (ayni(x, b[i]) ? 0 : 1), 0) < a.length / 2;
  const en = b.length + 1, t = esit ? null : new Uint16Array((a.length + 1) * en);
  if (t) for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i * en + j] = ayni(a[i], b[j]) ? t[(i + 1) * en + j + 1] + 1 : Math.max(t[(i + 1) * en + j], t[i * en + j + 1]);
  hedef.replaceChildren();
  let tampon = "", isaretli = false;
  const bosalt = () => { if (tampon) hedef.append(isaretli ? oge("mark", null, tampon) : tampon); tampon = ""; };
  for (let i = 0, j = 0; i < a.length;) {
    if (esit) j = i; else while (j < b.length && !ayni(a[i], b[j]) && t[i * en + j + 1] >= t[(i + 1) * en + j]) j++;
    const tamam = j < b.length && ayni(a[i], b[j]);
    if (a[i] === "\n") { bosalt(); hedef.append(oge("br")); } else { if (isaretli === tamam) { bosalt(); isaretli = !tamam; } tampon += a[i]; }
    if (tamam) j++;
    i++;
  }
  bosalt();
}

/** Sonuçtan satır listesi çıkarır: her kaynak satır bir sıra, karşısında çıktıları. */
export function siralar(belge, durum, sonuc, eskiler) {
  const kaynak = new Map(eskiler.map((s) => [s.id, s])), cikti = [], gorulen = new Map();
  for (const y of sonuc.satirlar) {
    const id = y.kaynak[0];
    let r = gorulen.get(id);
    if (!r) {
      r = { id, kaynak: y.kaynak, eski: y.kaynak.map((k) => kaynak.get(k)).filter(Boolean), yeni: [], neden: new Set(), cikan: null };
      gorulen.set(id, r);
      cikti.push(r);
    }
    r.yeni.push(y);
    y.neden.forEach((n) => r.neden.add(n));
  }
  const cikar = (id, neden) => { const e = kaynak.get(id); if (e) cikti.push({ id, kaynak: [id], eski: [e], yeni: [], neden: new Set(), cikan: neden }); };
  sonuc.cikan.forEach((c) => cikar(c.id, c.neden));
  durum.silinen.forEach((id) => cikar(id, "sildin"));
  for (const r of cikti) {
    r.bas = r.eski[0]?.bas ?? r.yeni[0]?.bas ?? 0;
    r.kayip = r.yeni.some((y) => /\uFFFD|\p{L}\?(?=\p{Ll})|(?<=^|\s)\?(?=\p{Ll})/mu.test(y.metin));
  }
  return cikti.sort((a, b) => a.bas - b.bas);
}

export class Liste {
  #sira = new Map(); acik = null; #suanki = null;
  constructor(kok, eylem) {
    this.kok = kok; this.eylem = eylem;
    kok.addEventListener("click", (o) => {
      const li = o.target.closest("li"), d = o.target.closest("[data-is]");
      if (!li || !d) return;
      const r = this.#sira.get(li.dataset.id)?.r;
      if (!r) return;
      if (d.dataset.is === "duzenle") this.duzenle(r); else eylem[d.dataset.is](r);
    });
  }

  goster(siralar) {
    const yeni = [], kalan = new Map(this.#sira);
    this.#sira = new Map();
    for (const r of siralar) {
      const id = String(r.id), imza = JSON.stringify([r.eski.map((e) => e.metin), r.yeni.map((y) => [y.metin, y.hizli]), [...r.neden], r.cikan]);
      let k = kalan.get(id);
      kalan.delete(id);
      if (this.acik?.id === r.id && k) { k.r = r; } else if (!k || k.imza !== imza) { const li = this.#kur(r); k = { li, imza, r }; } else { k.r = r; this.#zamanla(k.li, r); }
      this.#sira.set(id, k);
      yeni.push(k.li);
    }
    if (this.acik && !this.#sira.has(String(this.acik.id))) this.acik = null;
    // Yalnızca yeri değişenler taşınır, açık düzenleme kutusu odağını kaybetmez
    let yer = this.kok.firstChild;
    for (const li of yeni) { if (li === yer) yer = yer.nextSibling; else this.kok.insertBefore(li, yer); }
    while (yer) { const s = yer.nextSibling; yer.remove(); yer = s; }
  }

  #kur(r) {
    const li = oge("li", `satir${r.cikan ? " cikti" : ""}`);
    li.dataset.id = r.id;
    const zaman = oge("div", "zaman");
    if (r.yeni.length) {
      const git = oge("button", "git");
      git.dataset.is = "git"; git.title = "Filmde buraya git";
      zaman.append(git);
    }
    if (r.eski.length) zaman.append(oge("s"));
    const eski = oge("div", "eski"), yeniKutu = oge("div", "yeni");
    if (!r.eski.length) eski.append(oge("p", "soluk", "Sen ekledin"));
    const yeniTumu = r.yeni.map((y) => y.metin).join("\n");
    for (const e of r.eski) { const p = oge("p"); if (r.neden.has("harf") && r.eski.length === 1) farkKoy(p, e.metin, yeniTumu); else yaziKoy(p, e.metin); if (!e.metin) p.append(oge("span", "soluk", "(boş)")); eski.append(p); }
    if (r.cikan) yeniKutu.append(oge("p", "soluk", CIKAN[r.cikan]));
    r.yeni.forEach((y, i) => {
      const p = oge("p");
      if (r.neden.has("harf") && r.eski.length === 1 && r.yeni.length === 1) farkKoy(p, y.metin, r.eski[0].metin); else yaziKoy(p, y.metin);
      if (i > 0) p.prepend(oge("small", "ara-zaman"));
      yeniKutu.append(p);
    });
    const rozet = [...r.neden].filter((n) => NEDEN[n]);
    if (rozet.length || r.yeni.some((y) => y.hizli)) {
      const kutu = oge("div", "rozetler");
      rozet.forEach((n) => kutu.append(oge("span", `rozet ${n}`, NEDEN[n])));
      if (r.yeni.some((y) => y.hizli)) kutu.append(oge("span", "rozet dert", "hâlâ hızlı"));
      yeniKutu.append(kutu);
    }
    const is = oge("div", "isler");
    if (r.cikan === "sildin") { const g = oge("button", "dugme ince", "Geri getir"); g.dataset.is = "getir"; is.append(g); }
    else if (!r.cikan) for (const [ad, etiket, isAd] of [["igne", "Şu an bu söyleniyor", "nokta"], ["kalem", "Düzenle", "duzenle"], ["cop", "Sil", "sil"]]) { const d = simge(ad, etiket); d.dataset.is = isAd; is.append(d); }
    li.append(zaman, eski, yeniKutu, is);
    this.#zamanla(li, r);
    return li;
  }

  /** Kaydırınca yalnızca burası değişir. */
  #zamanla(li, r) {
    const koy = (e, metin) => { if (e && e.textContent !== metin) e.textContent = metin; };
    if (r.yeni.length) koy(li.querySelector(".git"), kisaYaz(r.yeni[0].bas));
    const s = li.querySelector(".zaman s");
    if (s) { koy(s, kisaYaz(r.eski[0].bas)); s.hidden = r.yeni.length > 0 && r.eski[0].bas === r.yeni[0].bas; }
    if (r.yeni.length > 1) li.querySelectorAll(".ara-zaman").forEach((e, i) => koy(e, kisaYaz(r.yeni[i + 1].bas)));
  }

  /** Satırın içinde düzenleme kutusu açar. */
  duzenle(r, yeniSatir = false) {
    if (this.acik) this.kapat();
    const k = this.#sira.get(String(r.id));
    if (!k) return;
    this.acik = { id: r.id };
    const bas = r.yeni[0].bas, son = r.yeni.at(-1).son;
    const f = oge("form", "duzenle");
    f.noValidate = true;
    f.innerHTML = `<label class="alan">Yazı <textarea rows="3" name="metin" spellcheck="false"></textarea></label>
      <div class="iki"><label class="alan">Başlasın <input name="bas" autocomplete="off"></label><label class="alan">Bitsin <input name="son" autocomplete="off"></label></div>
      ${yeniSatir ? "" : '<label class="kutu"><input type="checkbox" name="sonrakiler"><span>Bundan sonraki satırlar da aynı kadar kaysın</span></label>'}
      <p class="hata" role="alert"></p>
      <div class="duzenle-dugme"><button class="dugme sari">Tamam</button><button type="button" class="dugme" data-vazgec>Vazgeç</button></div>`;
    f.metin.value = r.yeni.map((y) => y.metin).join("\n");
    f.metin.rows = Math.max(2, Math.min(7, f.metin.value.split("\n").length));
    f.bas.value = yazSrt(bas); f.son.value = yazSrt(son);
    f.addEventListener("submit", (o) => {
      o.preventDefault();
      const hata = f.querySelector(".hata"), metin = f.metin.value.split("\n").map((s) => s.trim()).filter(Boolean).join("\n");
      const b = elleZaman(f.bas.value), s = elleZaman(f.son.value);
      const [mesaj, alan] = !metin ? ["Yazı boş kalamaz. Satırı istemiyorsan sil.", f.metin]
        : b == null ? ["Başlangıcı anlamadım. 00:01:23,400 ya da 1:23,4 gibi yaz.", f.bas]
          : s == null ? ["Bitişi anlamadım. 00:01:23,400 ya da 1:23,4 gibi yaz.", f.son]
            : s <= b ? ["Bitiş, başlangıçtan sonra olmalı.", f.son] : [null];
      hata.textContent = mesaj ?? "";
      f.querySelectorAll("[aria-invalid]").forEach((x) => x.removeAttribute("aria-invalid"));
      if (mesaj) { alan.setAttribute("aria-invalid", "true"); alan.focus(); return; }
      const guncel = this.#sira.get(String(r.id))?.r ?? r;
      this.kapat();
      this.eylem.kaydet(guncel, { metin, bas: b, son: s, zamanDegisti: b !== bas || s !== son, sonrakiler: f.sonrakiler?.checked ?? false });
    });
    f.querySelector("[data-vazgec]").addEventListener("click", () => { this.kapat(); if (yeniSatir) this.eylem.vazgec(r); });
    f.addEventListener("keydown", (o) => { if (o.key === "Escape") f.querySelector("[data-vazgec]").click(); if (o.key === "Enter" && (o.ctrlKey || o.metaKey)) f.requestSubmit(); });
    k.li.classList.add("acik");
    k.li.append(f);
    f.metin.focus();
    k.li.scrollIntoView({ block: "nearest" });
  }

  kapat() {
    const k = this.acik && this.#sira.get(String(this.acik.id));
    this.acik = null;
    if (k) { const li = this.#kur(k.r); k.li.replaceWith(li); k.li = li; k.imza = null; li.querySelector("[data-is=duzenle]")?.focus(); }
  }

  suan(id) {
    if (id === this.#suanki) return;
    this.#sira.get(String(this.#suanki))?.li.classList.remove("suan");
    this.#suanki = id;
    this.#sira.get(String(id))?.li.classList.add("suan");
  }
}
