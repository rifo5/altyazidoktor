// Örnek film: iki martı bir simit için plan yapar. Hepsi burada çizilir, dosyada video yoktur.
// Ağızların ne zaman açıldığı bellidir, böylece altyazının geç geldiği gözle görülür.

export const ORNEK_AD = "ORNEK_Simit_Plani.srt";
export const ORNEK_KAYMA = 2400; // örnek altyazı bu kadar geç gelir

// [başlangıç, bitiş, konuşan, yazı] - gerçek zamanlar, milisaniye
const KONUSMA = [
  [900, 2500, "", "[Martı çığlıkları]"],
  [3200, 5000, "A", "Şu çocuğun elindeki simidi gördün mü?"],
  [5500, 7300, "B", "Gördüm. Işıl ışıl, bol susamlı."],
  [7900, 12000, "A", "Plan şu: sen soldan yaklaşıp bağırıyorsun, ben de o şaşırınca simidi kaptığım gibi doğruca iskeleye uçuyorum."],
  [12500, 14300, "B", "Geçen sefer de öyle demiştin."],
  [14700, 16600, "A", "Geçen sefer rüzgâr vardı."],
  [17100, 19700, "B", "Rüzgâr değil. Ağzını açtın, simit düştü."],
  [20300, 22100, "A", "Bu iğrenç bir iftira!"],
  [22600, 26300, "B", "Çığlık atmadan önce ağzındakini yutman gerektiğini kaç kere söyledim sana?"],
  [26900, 28300, "A", "Şşş! Çocuk bize bakıyor."],
  [28900, 31100, "B", "Gülümse. İnsanlar gülümseyen martıyı sever."],
  [31700, 33500, "A", "Martılar gülümseyemez ki!"],
  [34100, 36300, "B", "O zaman ağlamaklı bak, o da işe yarar."],
  [37000, 39300, "A", "Bak, kendi eliyle uzatıyor…"],
  [40600, 42500, "B", "Yarısı benim, değil mi?"],
  [43200, 45600, "A", "Mmh. Tabii. Yarın."],
];
export const ORNEK_SURE = 50000;

const BOZ = { "ş": "þ", "ğ": "ð", "ı": "ý", "Ş": "Þ", "Ğ": "Ð", "İ": "Ý" };

/** Örnek altyazı dosyası: geç, harfleri bozuk, iki yerde üst üste binmiş, bir numarası eksik, sonunda reklam var. */
export function ornekSrt(yaz) {
  const satir = KONUSMA.map(([bas, son, , yazi]) => ({ bas: bas + ORNEK_KAYMA, son: son + ORNEK_KAYMA, yazi }));
  satir[4].son += 1100; // sonraki satırın üstüne biner
  satir[10].son += 1300;
  satir[9].son = satir[9].bas + 450; // göz açıp kapayınca geçer
  satir.push({ bas: 47600, son: 51000, yazi: "Daha çok altyazı için www.ornek-altyazi-sitesi.example" });
  return satir.map((s, i) => [
    i === 6 ? null : String(i + 1),
    `${yaz(s.bas)} --> ${i === 11 ? yaz(s.son).replace(",", ".") : yaz(s.son)}`,
    s.yazi.replace(/[şğıŞĞİ]/g, (h) => BOZ[h]), "",
  ].filter((x) => x !== null).join("\r\n")).join("\r\n");
}

/** 0-1 arası: o an konuşanın ağzı ne kadar açık */
export function agiz(kim, t) {
  const s = KONUSMA.find(([b, e, k]) => k === kim && t >= b && t < e);
  if (!s) return 0;
  const kenar = Math.min(1, (t - s[0]) / 90, (s[1] - t) / 140);
  const hece = Math.abs(Math.sin((t - s[0]) * 0.0132)) * (0.72 + 0.28 * Math.sin(t * 0.0041 + s[0]));
  return Math.max(0, kenar * hece);
}
export const ornekSesi = (t) => Math.max(agiz("A", t), agiz("B", t), t > 900 && t < 2500 ? 0.55 * Math.abs(Math.sin(t * 0.006)) : 0);

/* ---- Çizim: 1280 x 720 üzerinden ---- */
const yumusak = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

export function ornekCiz(c, en, boy, t) {
  c.save();
  c.scale(en / 1280, boy / 720);
  gok(c, t);
  const sal = Math.sin(t / 1300) * 4;
  c.translate(0, sal);
  korkuluk(c);
  const yut = yumusak(42600, 43100, t), kop = yumusak(39800, 40300, t), gel = yumusak(35600, 38800, t);
  const cek = t > 38800 && t < 40300 ? Math.sin(t / 45) * 3 : 0;
  // Çocuğun kolu simidi uzatır, simit ikiye bölününce geri çekilir
  const kolX = 1090 - 402 * gel + 480 * yumusak(40300, 41400, t), kolY = 452 - 26 * gel;
  marti(c, 410 + 18 * gel, 520, 1, agiz("A", t), t, yut);
  marti(c, 868 - 6 * gel, 520, -1, agiz("B", t), t + 700, 0);
  if (kop < 1) { kol(c, kolX + cek, kolY); simit(c, kolX - 44 + cek, kolY - 8, 46, 0, Math.PI * 2); } else if (t < 41500) kol(c, kolX, kolY);
  if (kop >= 1) {
    const d = yumusak(40300, 41000, t);
    if (yut < 1) simit(c, 640 - 62 * d, 400 + 6 * d, 46 * (1 - yut * 0.6), Math.PI * 0.55, Math.PI * 1.5);
    simit(c, 640 + 82 * d, 404 + 4 * d, 46, -Math.PI * 0.5, Math.PI * 0.5);
  }
  c.restore();
}

function gok(c, t) {
  let g = c.createLinearGradient(0, 0, 0, 430);
  g.addColorStop(0, "#335f86"); g.addColorStop(0.52, "#e58f63"); g.addColorStop(1, "#ffd98f");
  c.fillStyle = g; c.fillRect(0, -10, 1280, 450);
  c.fillStyle = "#fff0b8"; c.beginPath(); c.arc(645, 392, 58, 0, 7); c.fill();
  c.fillStyle = "rgba(255,238,214,.34)";
  for (const [x, y, w, h] of [[120, 96, 190, 15], [185, 118, 260, 12], [880, 70, 230, 14], [940, 92, 150, 10], [520, 168, 170, 9]]) {
    c.beginPath(); c.roundRect(((x + t * 0.004) % 1480) - 200, y, w, h, 9); c.fill();
  }
  // Karşı kıyı: kule, kubbeler, evler
  c.fillStyle = "#7d4f63";
  c.beginPath(); c.moveTo(0, 430); c.lineTo(0, 376);
  for (let x = 0; x <= 1280; x += 32) { const y = 384 - 20 * Math.sin(x / 190) - ((x * 7919) % 17); c.lineTo(x, y); c.lineTo(x + 32, y); }
  c.lineTo(1280, 430); c.fill();
  c.fillRect(214, 300, 42, 90); c.beginPath(); c.moveTo(206, 302); c.lineTo(235, 250); c.lineTo(264, 302); c.fill(); c.fillRect(208, 316, 54, 8);
  for (const [x, r] of [[1010, 42], [958, 22], [1062, 22]]) { c.beginPath(); c.arc(x, 366, r, Math.PI, 0); c.fill(); c.fillRect(x - r, 364, r * 2, 30); }
  for (const x of [916, 1104]) { c.fillRect(x - 4, 278, 8, 110); c.beginPath(); c.moveTo(x - 6, 280); c.lineTo(x, 254); c.lineTo(x + 6, 280); c.fill(); }
  g = c.createLinearGradient(0, 420, 0, 730);
  g.addColorStop(0, "#d98a68"); g.addColorStop(0.25, "#5b6f86"); g.addColorStop(1, "#1d3b55");
  c.fillStyle = g; c.fillRect(0, 420, 1280, 320);
  c.fillStyle = "rgba(255,226,160,.62)";
  for (let i = 0; i < 26; i++) {
    const y = 428 + i * 8.5, w = 26 + ((i * 53) % 70) + Math.sin(t / 420 + i * 1.7) * 20;
    c.fillRect(645 - w / 2 + Math.sin(t / 700 + i) * (5 + i * 0.9), y, w, 2.6);
  }
}

function korkuluk(c) {
  c.fillStyle = "#e9eef0";
  for (let x = 40; x < 1300; x += 170) c.fillRect(x, 545, 15, 200);
  c.fillRect(-20, 620, 1330, 11); c.fillRect(-20, 676, 1330, 11);
  c.fillStyle = "#8a4f2b"; c.beginPath(); c.roundRect(-20, 522, 1330, 32, 6); c.fill();
  c.fillStyle = "#a9683c"; c.fillRect(-20, 525, 1330, 8);
}

function marti(c, x, y, yon, acik, t, lokma) {
  c.save();
  c.translate(x, y + Math.sin(t / 380) * 2);
  c.scale(yon, 1);
  c.strokeStyle = "#e8833a"; c.lineWidth = 7; c.lineCap = "round";
  for (const b of [-16, 14]) { c.beginPath(); c.moveTo(b, -40); c.lineTo(b + 2, 0); c.lineTo(b + 18, 1); c.stroke(); }
  c.fillStyle = "#2c3440"; c.beginPath(); c.moveTo(-96, -98); c.lineTo(-168, -78); c.lineTo(-150, -66); c.lineTo(-92, -70); c.fill();
  c.fillStyle = "#fbfaf6"; c.beginPath(); c.ellipse(-14, -88, 100, 56, -0.18, 0, 7); c.fill();
  c.beginPath(); c.moveTo(20, -112); c.quadraticCurveTo(44, -170, 48, -204); c.lineTo(112, -196); c.quadraticCurveTo(108, -120, 66, -70); c.fill();
  c.fillStyle = "#9fb0bd"; c.beginPath(); c.moveTo(36, -112); c.quadraticCurveTo(-30, -146, -98, -108); c.quadraticCurveTo(-140, -88, -160, -84); c.quadraticCurveTo(-80, -40, 0, -62); c.quadraticCurveTo(34, -76, 36, -112); c.fill();
  c.fillStyle = "#84969f"; c.beginPath(); c.moveTo(-40, -76); c.quadraticCurveTo(-100, -70, -156, -84); c.quadraticCurveTo(-90, -46, -24, -58); c.fill();
  // Baş, gaga konuşurken açılır
  c.translate(82, -212); c.rotate(-0.05 - acik * 0.1);
  c.fillStyle = "#fbfaf6"; c.beginPath(); c.arc(0, 0, 44, 0, 7); c.fill();
  if (lokma > 0) { c.beginPath(); c.ellipse(20, 22, 30, 24 * lokma, 0, 0, 7); c.fill(); }
  c.fillStyle = "#f4a62a";
  c.save(); c.translate(34, 4); c.rotate(-acik * 0.26); c.beginPath(); c.moveTo(-4, -13); c.quadraticCurveTo(38, -16, 66, 4); c.quadraticCurveTo(68, 12, 60, 12); c.lineTo(-4, 5); c.fill(); c.restore();
  c.save(); c.translate(34, 8); c.rotate(acik * 0.42); c.fillStyle = "#e0891b"; c.beginPath(); c.moveTo(-6, -2); c.lineTo(52, 2); c.quadraticCurveTo(38, 14, -4, 13); c.fill(); c.fillStyle = "#c33a2c"; c.beginPath(); c.arc(38, 6, 4, 0, 7); c.fill(); c.restore();
  const kirp = (t % 4300) < 130;
  c.fillStyle = "#23222a";
  if (kirp) c.fillRect(6, -14, 15, 3); else { c.beginPath(); c.arc(13, -13, 7, 0, 7); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(15.5, -15.5, 2.3, 0, 7); c.fill(); }
  c.strokeStyle = "#23222a"; c.lineWidth = 4.5; c.beginPath(); c.moveTo(0, -28); c.lineTo(22, yon > 0 ? -25 : -30); c.stroke();
  c.restore();
}

function kol(c, x, y) {
  c.lineCap = "round";
  c.strokeStyle = "#2f7f79"; c.lineWidth = 62; c.beginPath(); c.moveTo(x + 84, y + 42); c.lineTo(x + 470, y + 330); c.stroke();
  c.strokeStyle = "#f3efe6"; c.lineWidth = 64; c.beginPath(); c.moveTo(x + 66, y + 30); c.lineTo(x + 74, y + 36); c.stroke();
  c.fillStyle = "#e7ae86"; c.beginPath(); c.ellipse(x + 34, y + 4, 36, 27, 0.35, 0, 7); c.fill();
  c.strokeStyle = "#e7ae86"; c.lineWidth = 15; c.beginPath(); c.moveTo(x + 26, y - 12); c.lineTo(x - 6, y - 16); c.moveTo(x + 24, y + 12); c.lineTo(x - 8, y + 10); c.stroke();
}

function simit(c, x, y, r, a, b) {
  c.lineCap = "round";
  c.strokeStyle = "#8d4a16"; c.lineWidth = r * 0.56; c.beginPath(); c.arc(x, y, r, a, b); c.stroke();
  c.strokeStyle = "#c4752c"; c.lineWidth = r * 0.42; c.beginPath(); c.arc(x, y - 1.5, r, a, b); c.stroke();
  c.fillStyle = "#ffe9bd";
  for (let i = 0; i < 26; i++) {
    const aci = a + ((b - a) * (i + 0.5)) / 26, u = r + (((i * 37) % 11) - 5) * 1.3;
    c.beginPath(); c.ellipse(x + Math.cos(aci) * u, y + Math.sin(aci) * u - 1, 2.9, 1.7, aci + i, 0, 7); c.fill();
  }
}
