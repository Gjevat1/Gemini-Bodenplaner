// Schnellknöpfe neben dem Zoom: Möbel fest, Möbel, Aufmaß, Boden-Verlegung
(() => {
  const KEY = "bodenplan-ansicht";
  let s = { fest: false, moebel: true, boden: true, mass: true };
  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  const dims = document.getElementById("btnToggleDims");
  document.head.insertAdjacentHTML("beforeend", `<style>
    #viewToggles{position:absolute;right:56px;bottom:8px;display:flex;flex-direction:column;gap:5px}
    #viewToggles button{width:54px;height:40px;padding:0;border-radius:8px;border:1px solid #cbd5e1;background:rgba(255,255,255,.92);color:#0f172a;font-size:15px;line-height:1.1}
    #viewToggles small{display:block;font-size:9px;font-weight:700}
    #viewToggles button.on{background:#0f172a;color:#fff;border-color:#0f172a}
  </style>`);
  const box = document.createElement("div"); box.id = "viewToggles";
  document.getElementById("canvasWrapper").appendChild(box);
  const list = [];
  function knopf(key, info, toggle) {
    const b = document.createElement("button"); b.type = "button";
    const paint = () => { const [icon, text, on] = info(); b.innerHTML = `${icon}<small>${text}</small>`; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); };
    b.onclick = () => { toggle(); save(); list.forEach(f => f()); window.__moebelApi.render(); };
    list.push(paint); box.appendChild(b);
  }
  knopf("fest", () => [s.fest ? "🔒" : "🔓", s.fest ? "Fest" : "Frei", s.fest], () => { s.fest = !s.fest; window.__moebel.abwaehlen(); });
  knopf("moebel", () => ["🛋️", "Möbel", s.moebel], () => { s.moebel = !s.moebel; window.__moebel.abwaehlen(); });
  knopf("mass", () => ["📏", "Aufmaß", s.mass], () => dims.click());
  knopf("boden", () => ["▦", "Boden", s.boden], () => { s.boden = !s.boden; });
  dims.addEventListener("click", () => { s.mass = dims.classList.contains("toggle-active"); save(); list.forEach(f => f()); });
  window.__ansicht = {
    get fest() { return s.fest; }, get moebel() { return s.moebel; }, get boden() { return s.boden; },
    neuesMoebel() { s.fest = false; s.moebel = true; save(); list.forEach(f => f()); }
  };
  if (!s.mass) { s.mass = true; dims.click(); }
  list.forEach(f => f()); window.__moebelApi.render();
})();
