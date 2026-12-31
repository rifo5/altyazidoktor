// Film şeridi: ortadaki kapıdan geçer. Üst sırada ses, ortada eski, altta yeni altyazı.
// "Yeni" sırası tutulup çekilince altyazı kayar, öbür yerler filmi sarar.

const renkler = () => {
  const s = getComputedStyle(document.documentElement);
  return Object.fromEntries(["serit", "serit-delik", "serit-yazi", "serit-soluk", "serit-eski", "sari", "sari-yazi", "kotu", "serit-ses", "kadife"].map((a) => [a, s.getPropertyValue(`--${a}`).trim()]));
};

function hazirla(tuval) {
  const oran = devicePixelRatio || 1, en = tuval.clientWidth, boy = tuval.clientHeight;
  if (tuval.width !== Math.round(en * oran) || tuval.height !== Math.round(boy * oran)) { tuval.width = Math.round(en * oran); tuval.height = Math.round(boy * oran); }
  const c = tuval.getContext("2d");
  c.setTransform(oran, 0, 0, oran, 0, 0);
  c.clearRect(0, 0, en, boy);
  return [c, en, boy];
}

const ilk = (dizi, ms) => { // bitişi ms'den sonra olan ilk satır (yaklaşık, sıralı dizide)
  let a = 0, b = dizi.length;
  while (a < b) { const o = (a + b) >> 1; if (dizi[o].bas < ms - 60000) a = o + 1; else b = o; }
  return a;
};
const duz = (m) => m.replace(/<[^>]+>|\{[^}]*\}/g, "").replace(/\n/g, " ");

export class Serit {
  veri = { an: 0, sure: 1, eski: [], yeni: [], dertli: [] };
  renk = renkler();
  constructor(tuval, harita, { ses, git, kaydir, birak }) {
    Object.assign(this, { tuval, harita, ses });
    let tutus = null;
    tuval.addEventListener("pointerdown", (o) => {
      if (o.button) return;
      tuval.setPointerCapture(o.pointerId);
      tutus = { x: o.clientX, an: this.veri.an, yeni: this.#yeniMi(o), oynadi: false };
    });
    tuval.addEventListener("pointermove", (o) => {
      if (!tutus) { tuval.classList.toggle("tut", this.#yeniMi(o)); return; }
      const fark = (o.clientX - tutus.x) / this.olcek;
      if (!tutus.oynadi && Math.abs(o.clientX - tutus.x) < 3) return;
      tutus.oynadi = true;
      tuval.classList.add("cekiyor");
      if (tutus.yeni) kaydir(Math.round(fark / 50) * 50); else git(tutus.an - fark);
    });
    const bitir = (o) => {
      if (!tutus) return;
      const t = tutus;
      tutus = null;
      tuval.classList.remove("cekiyor");
      if (!t.oynadi && o.type === "pointerup") git(this.veri.an + (o.clientX - tuval.getBoundingClientRect().left - tuval.clientWidth / 2) / this.olcek);
      if (t.yeni && t.oynadi) birak();
    };
    tuval.addEventListener("pointerup", bitir);
    tuval.addEventListener("pointercancel", bitir);

    const haritadan = (o) => { const k = harita.getBoundingClientRect(); git(((o.clientX - k.left) / k.width) * this.veri.sure); };
    harita.addEventListener("pointerdown", (o) => { harita.setPointerCapture(o.pointerId); haritadan(o); });
    harita.addEventListener("pointermove", (o) => { if (harita.hasPointerCapture(o.pointerId)) haritadan(o); });
    new ResizeObserver(() => { this.ciz(); this.haritaCiz(); }).observe(tuval);
  }

  get olcek() { return Math.max(28, Math.min(56, this.tuval.clientWidth / 18)) / 1000; } // piksel / ms
  #yeniMi(o) { const k = this.tuval.getBoundingClientRect(); return (o.clientY - k.top) / k.height > 0.62; }
  temaDegisti() { this.renk = renkler(); this.ciz(); this.haritaCiz(); }

  ciz() {
    const [c, en, boy] = hazirla(this.tuval);
    if (!en) return;
    const { an, eski, yeni } = this.veri, r = this.renk, o = this.olcek, orta = en / 2, x = (ms) => orta + (ms - an) * o;
    c.fillStyle = r.serit; c.fillRect(0, 0, en, boy);
    // Delikler filmle birlikte kayar
    c.fillStyle = r["serit-delik"];
    const adim = 22, kay = ((-an * o) % adim + adim) % adim;
    for (let i = kay - adim; i < en; i += adim) for (const y of [4, boy - 11]) { c.beginPath(); c.roundRect(i, y, 11, 7, 2); c.fill(); }

    const ust = 18, alt = boy - 17, sesBoy = 26, sira = (alt - ust - sesBoy - 8) / 2;
    // Ses
    const adimMs = 50, ilkMs = Math.floor((an - orta / o) / adimMs) * adimMs;
    c.fillStyle = r["serit-ses"];
    let duyulan = false;
    for (let ms = Math.max(0, ilkMs); ms < an + orta / o; ms += adimMs) {
      const s = this.ses(ms);
      if (s == null) continue;
      duyulan = true;
      const h = Math.max(1.5, s * sesBoy);
      c.fillRect(x(ms), ust + (sesBoy - h) / 2, Math.max(1.4, adimMs * o - 1), h);
    }
    c.font = "500 12px 'Sofia Sans', sans-serif"; c.textBaseline = "middle";
    if (!duyulan) { c.fillStyle = r["serit-soluk"]; c.fillText("Filmi oynatınca sesi burada görünür", 12, ust + sesBoy / 2); }

    const bloklar = (dizi, y, dolgu, yazi) => {
      for (let i = ilk(dizi, an - orta / o); i < dizi.length && x(dizi[i].bas) < en; i++) {
        const s = dizi[i], a = x(s.bas), b = x(s.son);
        if (b < 0) continue;
        const g = Math.max(3, b - a - 1), dar = s.biner ? sira * 0.62 : sira;
        c.fillStyle = s.biner ? r.kotu : dolgu;
        c.beginPath(); c.roundRect(a, y + (s.biner ? sira - dar : 0), g, dar, 4); c.fill();
        if (g < 24) continue;
        c.save();
        c.beginPath(); c.rect(a, y, g - 4, sira); c.clip();
        c.fillStyle = s.biner ? "#fff" : yazi;
        c.fillText(duz(s.metin), Math.max(a, 0) + 6, y + (s.biner ? sira - dar / 2 : sira / 2) + 1);
        c.restore();
      }
    };
    bloklar(eski, ust + sesBoy + 4, r["serit-eski"], r["serit-yazi"]);
    bloklar(yeni, ust + sesBoy + 8 + sira, r.sari, r["sari-yazi"]);
    c.fillStyle = "#fff"; c.fillRect(orta - 1, 0, 2, boy);
    c.beginPath(); c.moveTo(orta - 7, 0); c.lineTo(orta + 7, 0); c.lineTo(orta, 9); c.fill();
  }

  /** Bütün film: her altyazı bir çizgi, dertli yerler kırmızı. */
  haritaCiz() {
    const [c, en, boy] = hazirla(this.harita);
    if (!en) return;
    const { an, sure, yeni, dertli } = this.veri, r = this.renk, x = (ms) => (ms / sure) * en;
    c.fillStyle = r.serit; c.beginPath(); c.roundRect(0, 0, en, boy, 4); c.fill();
    c.fillStyle = r["serit-eski"];
    for (const s of yeni) c.fillRect(x(s.bas), boy * 0.42, Math.max(1, x(s.son - s.bas)), boy * 0.36);
    c.fillStyle = r.kotu;
    for (const ms of dertli) c.fillRect(x(ms) - 1, 3, 2, boy * 0.28);
    c.fillStyle = "#fff"; c.fillRect(Math.min(en - 3, x(an) - 1.5), 0, 3, boy);
  }
}
