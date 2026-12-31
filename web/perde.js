// Sinema perdesi: gerçek filmi, çizilmiş örneği ya da film yoksa yalnızca saati oynatır.
import { agiz, ORNEK_SURE, ornekCiz, ornekSesi } from "./ornek.js";

const DILIM = 50; // ses şeridinin bir dilimi, ms
const $ = (id) => document.getElementById(id);

/** Etiketli altyazıyı güvenli biçimde sayfaya koyar. Yalnızca i, b, u ve renk tanınır. */
export function yaziKoy(hedef, metin) {
  hedef.replaceChildren();
  const yigin = [hedef];
  for (const [p] of metin.replace(/\{\\[^}]*\}/g, "").matchAll(/<\/?(?:i|b|u|font)\b[^>]*>|\n|[^<\n]+|</gi)) {
    if (p === "\n") { yigin.at(-1).append(document.createElement("br")); continue; }
    const e = /^<(\/?)(i|b|u|font)\b([^>]*)>$/i.exec(p);
    if (!e) { yigin.at(-1).append(p); continue; }
    if (e[1]) { if (yigin.length > 1) yigin.pop(); continue; }
    const oge = document.createElement(e[2].toLowerCase() === "font" ? "span" : e[2]);
    const renk = /color\s*=\s*["']?(#[\da-f]{6}|[a-z]+)/i.exec(e[3])?.[1];
    if (renk) oge.style.color = renk;
    yigin.at(-1).append(oge);
    yigin.push(oge);
  }
}

export class Perde {
  tur = "yok"; // yok | ornek | video
  sessiz = false;
  #an = 0; #saat = 0; #calisiyor = false; #dongu = 0;
  #ses = null; #dalga = new Map(); #sonSure = 0; #anahtar = ""; #liste = { eski: [], yeni: [] };
  gorunum = "yeni";

  constructor({ olunca, durum, uyari }) {
    this.video = $("video"); this.cizim = $("cizim"); this.yazi = $("yazi");
    this.olunca = olunca; this.durumDegisti = durum; this.uyari = uyari;
    const v = this.video;
    v.addEventListener("play", () => this.#durumla(true));
    v.addEventListener("pause", () => this.#durumla(false));
    v.addEventListener("seeked", () => this.ciz());
    v.addEventListener("loadedmetadata", () => { if (!v.videoWidth) this.uyari("Bu dosyanın yalnızca sesi açıldı, görüntüsünü tarayıcı çözemiyor. Eşitlemek için ses yeter."); this.ciz(); });
    v.addEventListener("error", () => {
      if (this.tur !== "video" || !v.currentSrc) return;
      this.filmKoy("yok");
      this.uyari("Tarayıcı bu filmi açamadı. Filmi kendi oynatıcında aç, bir cümlenin söylendiği süreyi “Şu an söylenen cümleyi seç” penceresine yaz.");
    });
    // Arka plandaki sekmede kareler durur, martının sesi takılı kalmasın. Gerçek film arkada çalmayı sürdürür.
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.tur !== "video") this.dur(); });
    new ResizeObserver(() => this.ciz()).observe($("ekran"));
  }

  get an() { return this.tur === "video" ? this.video.currentTime * 1000 : this.#an; }
  get sure() { return this.tur === "video" && Number.isFinite(this.video.duration) ? this.video.duration * 1000 : this.tur === "ornek" ? ORNEK_SURE : this.#sonSure + 5000; }
  get oynuyor() { return this.#calisiyor; }

  altyaziKoy(eski, yeni) {
    this.#liste = { eski, yeni };
    this.#sonSure = Math.max(eski.at(-1)?.son ?? 0, yeni.at(-1)?.son ?? 0);
    this.#anahtar = "";
    this.ciz();
  }

  /** tur: "yok" | "ornek" | "video". Videoda adres verilir. */
  filmKoy(tur, adres = null) {
    this.dur();
    this.tur = tur; this.#an = 0; this.#dalga.clear();
    this.video.hidden = tur !== "video"; this.cizim.hidden = tur !== "ornek"; $("filmsiz").hidden = tur !== "yok";
    if (tur === "video") this.video.src = adres; else { this.video.removeAttribute("src"); this.video.load(); }
    this.uyari(null);
    this.ciz();
  }

  async oynat() {
    if (this.tur !== "yok") this.#sesKur();
    if (this.tur === "video") { try { await this.video.play(); } catch { this.#durumla(false); } return; }
    if (this.an >= this.sure - 50) this.#an = 0;
    this.#saat = performance.now();
    this.#durumla(true);
  }
  dur() { if (this.tur === "video") this.video.pause(); this.#durumla(false); }
  degistir() { if (this.#calisiyor) this.dur(); else this.oynat(); }

  git(ms) {
    const hedef = Math.max(0, Math.min(ms, this.sure));
    if (this.tur === "video") this.video.currentTime = hedef / 1000; else { this.#an = hedef; this.#saat = performance.now(); }
    this.ciz();
  }
  sus(sessiz) { this.sessiz = sessiz; this.video.muted = sessiz; if (this.#ses) this.#ses.cikis.gain.value = sessiz ? 0 : 1; }

  #durumla(calisiyor) {
    this.#calisiyor = calisiyor;
    this.durumDegisti(calisiyor);
    cancelAnimationFrame(this.#dongu);
    if (calisiyor) this.#dongu = requestAnimationFrame(() => this.#kare());
    else if (this.#ses) this.#ses.gaga.forEach((g) => { g.gain.value = 0; });
  }

  #kare() {
    if (!this.#calisiyor) return;
    if (this.tur !== "video") {
      const simdi = performance.now();
      this.#an += simdi - this.#saat;
      this.#saat = simdi;
      if (this.#an >= this.sure) { this.#an = this.sure; this.ciz(); this.dur(); return; }
    }
    this.#sesiOlc();
    this.ciz();
    this.#dongu = requestAnimationFrame(() => this.#kare());
  }

  ciz() {
    const an = this.an;
    if (this.tur === "ornek") {
      const { cizim } = this, oran = devicePixelRatio || 1, en = Math.round(cizim.clientWidth * oran), boy = Math.round(cizim.clientHeight * oran);
      if (en && boy) { if (cizim.width !== en || cizim.height !== boy) { cizim.width = en; cizim.height = boy; } ornekCiz(cizim.getContext("2d"), en, boy, an); }
    }
    const gorunen = this.#liste[this.gorunum].filter((s) => an >= s.bas && an < s.son);
    const anahtar = this.gorunum + gorunen.map((s) => `${s.bas}:${s.metin}`).join("|");
    if (anahtar !== this.#anahtar) {
      this.#anahtar = anahtar;
      this.yazi.replaceChildren(...["ust", "alt"].map((yer) => {
        const kutu = Object.assign(document.createElement("div"), { className: yer });
        for (const s of gorunen.filter((x) => /\{\\an[789]\}/.test(x.metin) === (yer === "ust"))) {
          const p = document.createElement("p");
          yaziKoy(p, s.metin);
          kutu.append(p);
        }
        return kutu;
      }));
    }
    this.olunca(an);
  }

  /* ---- Ses: dinlenen yerin dalgası şeride çizilir ---- */
  #sesKur() {
    if (this.#ses) { this.#ses.baglam.resume(); return; }
    let baglam;
    try { baglam = new AudioContext(); } catch { return; }
    const cikis = baglam.createGain(), olcer = baglam.createAnalyser();
    cikis.gain.value = this.sessiz ? 0 : 1;
    cikis.connect(baglam.destination);
    olcer.fftSize = 1024;
    baglam.createMediaElementSource(this.video).connect(olcer);
    olcer.connect(cikis);
    // Martılar: iki ayrı perdeden cıyaklama
    const gaga = [["A", 620], ["B", 410]].map(([kim, hz]) => {
      const ses = baglam.createOscillator(), kisik = baglam.createGain(), suzgec = baglam.createBiquadFilter();
      ses.type = "sawtooth"; ses.frequency.value = hz; suzgec.type = "bandpass"; suzgec.frequency.value = hz * 2.2; suzgec.Q.value = 2; kisik.gain.value = 0;
      ses.connect(suzgec).connect(kisik).connect(cikis);
      ses.start();
      return Object.assign(kisik, { kim, hz, ses });
    });
    this.#ses = { baglam, cikis, olcer, gaga, tampon: new Float32Array(1024) };
    this.sus(this.sessiz);
  }

  #sesiOlc() {
    const s = this.#ses;
    if (!s) return;
    if (this.tur === "ornek") {
      for (const g of s.gaga) {
        const acik = agiz(g.kim, this.#an);
        g.gain.setTargetAtTime(acik * 0.16, s.baglam.currentTime, 0.012);
        g.ses.frequency.setTargetAtTime(g.hz * (0.85 + acik * 0.35), s.baglam.currentTime, 0.02);
      }
      return;
    }
    s.olcer.getFloatTimeDomainData(s.tampon);
    let toplam = 0;
    for (const x of s.tampon) toplam += x * x;
    const seviye = Math.min(1, Math.sqrt(toplam / s.tampon.length) * 4.5), dilim = Math.floor(this.an / DILIM);
    this.#dalga.set(dilim, Math.max(this.#dalga.get(dilim) ?? 0, seviye));
  }

  /** O andaki ses, 0-1. Henüz dinlenmediyse null. */
  sesSeviyesi(ms) {
    if (this.tur === "ornek") return ornekSesi(ms);
    if (this.tur === "yok") return null;
    return this.#dalga.get(Math.floor(ms / DILIM)) ?? null;
  }
  /** Tarayıcı filmin sesini çözemediyse true (MKV içindeki AC3, DTS gibi). */
  get sesYok() { const v = this.video; return this.tur === "video" && v.currentTime > 4 && v.webkitAudioDecodedByteCount === 0; }
}
