// Giriş noktası. baslat.bat ve hizli-duzelt.bat burayı çağırır.
//   node altyazidoktor.mjs [dosya ya da klasör...]          arayüzü açar
//   node altyazidoktor.mjs --hizli dosya... [--kaydir -2,4] arayüzsüz düzeltir
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { elleKayma } from "./web/cekirdek/zaman.js";
import { topla, Yazici } from "./sunucu/dosyalar.mjs";
import { hizliDuzelt } from "./sunucu/hizli.mjs";
import { dinle, sunucuKur } from "./sunucu/sunucu.mjs";

/**
 * Gezgin, adında boşluk olmayan ama & geçen dosyayı .bat üstüne bırakınca tırnaksız verir ve cmd komutu oradan keser.
 * %TEMP% gibi parçaları da kendi değeriyle değiştirir. .bat bu yüzden ham komut satırını da gönderir,
 * verilen dosya bulunamazsa oradan okunur.
 */
export function hamKomuttan(ham, bat) {
  const yer = ham.toLowerCase().lastIndexOf(bat.toLowerCase());
  if (yer < 0) return [];
  const kuyruk = ham.slice(yer + bat.length).replace(/^"/, "").trim().replace(/"$/, (t) => ((ham.slice(yer + bat.length).match(/"/g)?.length ?? 0) % 2 ? t : ""));
  return [...kuyruk.matchAll(/"([^"]+)"|([^\s"]+)/g)].map((e) => e[1] ?? e[2]);
}

function argumanlar() {
  const verilen = process.argv.slice(2);
  const dosya = [], secenek = { hizli: false, acma: false, kaydir: null };
  for (let i = 0; i < verilen.length; i++) {
    if (verilen[i] === "--hizli") secenek.hizli = true;
    else if (verilen[i] === "--acma") secenek.acma = true;
    else if (verilen[i] === "--kaydir") secenek.kaydir = verilen[++i] ?? "";
    else dosya.push(verilen[i]);
  }
  const { ALTYAZI_KOMUT: ham, ALTYAZI_BAT: bat } = process.env;
  if (ham && bat && !dosya.every((d) => existsSync(d))) {
    const hamdan = hamKomuttan(ham, bat).filter((d) => existsSync(d));
    if (hamdan.length) return { dosya: hamdan, ...secenek };
  }
  return { dosya, ...secenek };
}

async function hizli(dosya, kaydir) {
  if (!dosya.length) {
    console.log("\n  Altyazı dosyasını (ya da klasörü) fareyle tutup hizli-duzelt.bat dosyasının üstüne bırak.\n  Düzeltilmişi yanına yazılır, aslına dokunulmaz.\n");
    return 0;
  }
  const { altyazilar, sorun } = topla(dosya);
  sorun.forEach((s) => console.log(`  ${s}`));
  if (!altyazilar.length) { console.log("\n  Düzeltilecek altyazı bulamadım.\n"); return 1; }

  let kayma = kaydir == null ? null : elleKayma(kaydir);
  if (kaydir != null && kayma == null) { console.log(`  "${kaydir}" bir saniye değeri değil. Örnek: --kaydir -2,4`); return 1; }
  if (kayma == null && process.stdin.isTTY) {
    const soru = createInterface({ input: process.stdin, output: process.stdout });
    console.log("\n  Altyazı kaç saniye kaysın?\n  Geç geliyorsa eksi yaz (-2,4), erken geliyorsa artı (1,5). Kayma yoksa Enter.");
    while (kayma == null) {
      const y = await soru.question("  > ");
      kayma = y.trim() ? elleKayma(y) : 0;
      if (kayma == null) console.log("  Anlamadım. Yalnızca sayı yaz, örneğin -2,4");
    }
    soru.close();
  }
  const yazici = new Yazici();
  let hatali = 0;
  for (const { yol } of altyazilar) {
    try {
      const s = hizliDuzelt(yol, yazici, kayma ?? 0);
      console.log(`\n  ${s.ad}\n    ${s.yapilan.length ? `Onarıldı: ${s.yapilan.join(", ")}.` : "Onarılacak bir şey bulamadım."}`);
      s.not.forEach((n) => console.log(`    ${n}`));
      console.log(`    Yazıldı: ${s.yeni}`);
    } catch (h) { hatali++; console.log(`\n  ${yol}\n    Olmadı: ${h.message}`); }
  }
  console.log("");
  return hatali ? 1 : 0;
}

async function arayuz(dosya, acma) {
  const { altyazilar, filmler, sorun } = dosya.length ? topla(dosya) : { altyazilar: [], filmler: [], sorun: [] };
  sorun.forEach((s) => console.log(`  ${s}`));
  const { sunucu } = sunucuKur({ altyazilar, filmler });
  const adres = `http://127.0.0.1:${await dinle(sunucu)}/`;
  console.log(`\n  AltyazıDoktor açık: ${adres}`);
  if (altyazilar.length) console.log(`  ${altyazilar.length} altyazı yüklendi.`);
  console.log("  Bu pencereyi kapatınca uygulama da kapanır.\n");
  if (!acma && process.platform === "win32") spawn("cmd", ["/c", "start", "", adres], { stdio: "ignore", windowsHide: true }).on("error", () => {});
}

const a = argumanlar();
try {
  if (a.hizli) process.exitCode = await hizli(a.dosya, a.kaydir);
  else await arayuz(a.dosya, a.acma);
} catch (h) {
  console.log(`\n  ${h.message}\n`);
  process.exitCode = 1;
}
