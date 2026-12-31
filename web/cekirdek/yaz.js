// Satırları yeniden dosyaya çevirir. Numaralar baştan verilir.
import { yazSrt } from "./zaman.js";

export const srtYaz = (satirlar) => satirlar
  .map((s, i) => `${i + 1}\r\n${yazSrt(s.bas)} --> ${yazSrt(s.son)}\r\n${s.metin.replace(/\n/g, "\r\n")}\r\n`).join("\r\n");

export function vttYaz(satirlar) {
  const govde = satirlar.map((s) => {
    const ust = /\{\\an[789]\}/.test(s.metin) ? " line:5%" : "";
    const metin = s.metin.replace(/\{\\[^}]*\}|<\/?font[^>]*>/gi, "")
      .replace(/&/g, "&amp;").replace(/<(?!\/?[biu]>)/gi, "&lt;");
    return `${yazSrt(s.bas, ".")} --> ${yazSrt(s.son, ".")}${ust}\n${metin}\n`;
  });
  return `WEBVTT\n\n${govde.join("\n")}`;
}

/** "Film.2019.tr.srt" -> "Film.2019.tr" */
export const uzantisiz = (ad) => ad.replace(/\.(srt|vtt|ass|ssa|txt)$/i, "");
