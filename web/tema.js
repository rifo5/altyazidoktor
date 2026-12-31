// Sayfa çizilmeden önce çalışır ki koyu temada beyaz ekran parlamasın
(() => {
  let tema = null;
  try { tema = JSON.parse(localStorage.getItem("altyazidoktor") ?? "{}").tema ?? null; } catch { /* boş ver */ }
  document.documentElement.dataset.tema = tema ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "koyu" : "acik");
})();
