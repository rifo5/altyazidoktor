// Zaman yazımı. İçeride her şey milisaniye.

const iki = (n) => String(n).padStart(2, "0");

export function yazSrt(ms, ayrac = ",") {
  ms = Math.max(0, Math.round(ms));
  return `${iki(Math.floor(ms / 3600000))}:${iki(Math.floor(ms / 60000) % 60)}:${iki(Math.floor(ms / 1000) % 60)}${ayrac}${String(ms % 1000).padStart(3, "0")}`;
}

/** Ekranda gösterilen kısa hali: 1:02:03,4 ya da 02:03,4 */
export function kisaYaz(ms) {
  const onda = Math.max(0, Math.round(ms / 100));
  const s = Math.floor(onda / 10), saat = Math.floor(s / 3600);
  return `${saat ? `${saat}:` : ""}${iki(Math.floor(s / 60) % 60)}:${iki(s % 60)},${onda % 10}`;
}

/** Kaymayı işaretiyle yazar: −2,4 */
export function kaymaYaz(ms, basamak = Math.abs(ms) % 100 ? 2 : 1) {
  const isaret = ms > 0 ? "+" : ms < 0 ? "−" : "";
  return isaret + (Math.abs(ms) / 1000).toFixed(basamak).replace(".", ",");
}

/** Dosyadaki zaman: 00:01:02,500 yanında 0:1:2.5, 01:02,500 ve 00:01:02:500 de okunur. */
export function cozZaman(metin) {
  const e = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[.,:](\d{1,3}))?$/.exec(metin.replace(/\s+/g, ""));
  if (!e) return null;
  return (Number(e[1] ?? 0) * 3600 + Number(e[2]) * 60 + Number(e[3])) * 1000 + Number((e[4] ?? "").padEnd(3, "0"));
}

/** Kullanıcının elle yazdığı: "83,4", "1:23,4", "1.02.03" ya da "1:02:03,400". Anlaşılmazsa null. */
export function elleZaman(metin) {
  const m = metin.trim();
  if (/^\d+(?:[.,]\d{1,3})?$/.test(m)) return Math.round(Number(m.replace(",", ".")) * 1000);
  const ms = cozZaman(/^\d{1,2}\.\d{2}\.\d{2}/.test(m) ? m.replace(".", ":").replace(".", ":") : m);
  const parca = m.split(m.includes(":") ? ":" : ".");
  return ms == null || parca.length > 3 || parca.slice(1).some((p) => parseFloat(p) >= 60) ? null : ms;
}

/** Elle yazılan kayma: "-2,4", "+1.5", "3 sn". Anlaşılmazsa null. */
export function elleKayma(metin) {
  const m = metin.trim().replace(/[−–]/g, "-").replace(/\s*(sn|saniye|s)\.?$/i, "").replace(/\s+/g, "");
  if (!/^[+-]?\d{1,5}(?:[.,]\d{1,3})?$/.test(m)) return null;
  return Math.round(Number(m.replace(",", ".")) * 1000);
}
