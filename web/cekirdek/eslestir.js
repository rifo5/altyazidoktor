// Altyazının filmini adından bulur.
const govde = (ad) => ad.split(/[\\/]/).at(-1).replace(/\.[^.]+$/, "");
const sade = (ad) => govde(ad).toLocaleLowerCase("tr").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function bolumNo(ad) {
  const e = /s(\d{1,2})[ ._-]*e(\d{1,3})|(?:^|\D)(\d{1,2})x(\d{2,3})(?:\D|$)/i.exec(govde(ad));
  return e ? `${Number(e[1] ?? e[3])}x${Number(e[2] ?? e[4])}` : null;
}

/** Aynı ad ("Film.mp4" ile "Film.tr.srt") ya da aynı bölüm (S01E02). Emin değilse null. */
export function filmEsle(altyazi, filmler) {
  const a = sade(altyazi);
  const adas = filmler.filter((f) => a === sade(f) || a.startsWith(`${sade(f)} `)).sort((x, y) => sade(y).length - sade(x).length);
  if (adas.length) return adas[0];
  const b = bolumNo(altyazi), ayni = b ? filmler.filter((f) => bolumNo(f) === b) : [];
  return ayni.length === 1 ? ayni[0] : null;
}
