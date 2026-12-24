// App installierbar machen und offline starten
(() => {
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("./sw.js").catch(console.error);
  let prompt = null, btn = null;
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault(); prompt = e;
    if (btn) return;
    btn = document.createElement("button");
    btn.type = "button"; btn.textContent = "📲 App installieren";
    btn.style.cssText = "position:fixed;left:10px;bottom:10px;z-index:30;padding:10px 14px;border:0;border-radius:8px;background:#f97316;color:#fff;font-weight:700";
    btn.onclick = async () => { if (!prompt) return; prompt.prompt(); await prompt.userChoice; prompt = null; btn.remove(); btn = null; };
    document.body.appendChild(btn);
  });
  window.addEventListener("appinstalled", () => { if (btn) btn.remove(); btn = null; });
})();
