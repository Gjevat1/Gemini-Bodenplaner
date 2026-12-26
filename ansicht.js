// Schnellknöpfe neben dem Zoom: Möbel fest, Möbel, Aufmaß, Boden-Verlegung
(() => {
  const KEY = "bodenplan-ansicht";
  let s = { fest: false, moebel: true, boden: true, mass: true };
  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  const dims = document.getElementById("btnToggleDims");
  document.head.insertAdjacentHTML("beforeend", `<style>
    #canvasWrapper .zoom-controls{max-height:calc(100% - 16px);overflow-y:auto;gap:6px}
    #canvasWrapper .zoom-controls button{flex:0 0 42px;width:54px;height:42px;margin:0;padding:0;border-radius:8px;border:1px solid #cbd5e1;font-size:15px;line-height:1.1}
    #canvasWrapper .zoom-controls.zu button:not(#btnKlapp){display:none}
    .zoom-controls small{display:block;font-size:9px;font-weight:700}
    .zoom-controls button.on{background:#0f172a;color:#fff}
  </style>`);
  const box = document.querySelector(".zoom-controls");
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
  const klapp = document.createElement("button"); klapp.type = "button"; klapp.id = "btnKlapp";
  const auf = () => { const zu = box.classList.contains("zu"); klapp.textContent = zu ? "☰" : "✕"; klapp.setAttribute("aria-label", zu ? "Knöpfe aufklappen" : "Knöpfe zuklappen"); };
  klapp.onclick = () => { box.classList.toggle("zu"); auf(); };
  box.appendChild(klapp); box.classList.add("zu"); auf();
  if (!s.mass) { s.mass = true; dims.click(); }
  list.forEach(f => f()); window.__moebelApi.render();
})();
