// Seitenleiste in Glasoptik. Die vorhandenen Knöpfe werden nur umgehängt, ihre Funktion bleibt.
(() => {
  const $ = id => document.getElementById(id);
  const q = s => document.querySelector(s);
  document.head.insertAdjacentHTML("beforeend", `<style>
    .app-header,.floor-bar,.toolbar,.metrics-bar{display:none !important}
    #menuRow{position:fixed;left:8px;top:calc(8px + env(safe-area-inset-top,0px));z-index:35;width:54px;max-height:calc(100% - 24px);display:flex;flex-direction:column;gap:4px;padding:5px;overflow-y:auto;overflow-x:hidden;border-radius:22px;color:#0f172a;
      background:linear-gradient(170deg,rgba(255,255,255,.42),rgba(148,163,184,.22));-webkit-backdrop-filter:blur(3px) saturate(160%);backdrop-filter:blur(3px) saturate(160%);border:1px solid rgba(71,85,105,.3);box-shadow:0 12px 32px rgba(15,23,42,.35),inset 0 1px 0 rgba(255,255,255,.18);transition:width .28s cubic-bezier(.2,.8,.2,1)}
    #menuRow.wide{width:230px}
    #menuRow:not(.wide){border-radius:18px}
    #menuRow:not(.wide)>button:not(#menu-toggle),#menuRow:not(.wide)>.menu-panel{display:none}
    #menuRow.wide>button,#menuRow.wide>.menu-panel:not(.hidden){animation:menuIn .25s ease}
    #menu-toggle .ic{font-size:24px}
    #menuPill{position:absolute;left:5px;right:5px;top:0;height:44px;border-radius:14px;background:rgba(255,255,255,.35);border:1px solid rgba(71,85,105,.3);box-shadow:inset 0 1px 0 rgba(255,255,255,.35);pointer-events:none;transition:transform .3s cubic-bezier(.2,.8,.2,1),opacity .2s;opacity:0}
    #menuRow>button{position:relative;flex:0 0 44px;display:flex;align-items:center;gap:10px;width:100%;padding:0 0 0 9px;border:0;border-radius:14px;background:transparent;color:#0f172a;font-size:20px;text-shadow:0 0 4px #fff;text-align:left;white-space:nowrap;overflow:hidden}
    #menuRow>button.on{background:rgba(249,115,22,.85)}
    #menuRow .ic{flex:0 0 24px;text-align:center;line-height:1.1}
    #menuRow .ic small{display:block;font-size:9px;font-weight:700}
    #menuRow .tx{font-size:14px;font-weight:700;opacity:0;transition:opacity .2s}
    #menuRow.wide .tx{opacity:1}
    .menu-panel{display:flex;flex-direction:column;gap:4px;margin:0 0 4px 20px;padding-left:8px;border-left:1px solid rgba(71,85,105,.4);animation:menuIn .22s ease}
    .menu-panel.hidden{display:none}
    @keyframes menuIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
    @media (prefers-reduced-motion:reduce){#menuRow,#menuRow *{transition:none !important;animation:none !important}}
    .menu-panel button{flex:0 0 auto;width:100%;min-height:38px;margin:0;padding:6px 10px;text-align:left;border-radius:10px;border:1px solid rgba(71,85,105,.25);background:rgba(255,255,255,.4);color:#0f172a;font-size:13px;font-weight:700}
    .menu-panel button.active,.menu-panel button.toggle-active{background:rgba(249,115,22,.9)}
    .menu-panel button.danger{background:rgba(153,27,27,.85);color:#fff}
    .menu-panel #projectName{width:100%;padding:8px;border-radius:10px;border:1px solid rgba(71,85,105,.4);background:rgba(255,255,255,.6);color:#0f172a;font-size:14px}
    .menu-panel .floor-tabs{display:flex;flex-direction:column;gap:4px;overflow:visible}
  </style>`);

  const row = document.createElement("nav"); row.id = "menuRow";
  document.body.appendChild(row);
  const pill = document.createElement("div"); pill.id = "menuPill"; row.appendChild(pill);
  const panels = [], buttons = {};

  // Markierung gleitet zum gewählten Punkt
  const glide = b => { pill.style.opacity = b ? 1 : 0; if (b) pill.style.transform = `translateY(${b.offsetTop}px)`; };
  const wide = on => { row.classList.toggle("wide", on); toggle.querySelector(".ic").textContent = on ? "✕" : "☰"; toggle.querySelector(".tx").textContent = on ? "Schließen" : "Menü"; toggle.setAttribute("aria-label", on ? "Menü schließen" : "Menü öffnen"); toggle.setAttribute("aria-expanded", on); };
  const closeAll = () => { panels.forEach(p => p.classList.add("hidden")); Object.values(buttons).forEach(b => b.classList.remove("open")); wide(false); glide(null); };
  function button(id, icon, title) {
    const b = document.createElement("button");
    b.type = "button"; b.id = "menu-" + id; b.title = title; b.setAttribute("aria-label", title);
    b.innerHTML = `<span class="ic">${icon}</span><span class="tx">${title}</span>`;
    row.appendChild(b); buttons[id] = b; return b;
  }
  const toggle = button("toggle", "☰", "Menü");
  toggle.onclick = () => { if (row.classList.contains("wide")) closeAll(); else wide(true); };
  function menu(id, icon, title, items) {
    const b = button(id, icon, title), p = document.createElement("div");
    p.className = "menu-panel hidden"; p.id = "panel-" + id;
    items.filter(Boolean).forEach(([el, label]) => { if (label) el.textContent = label; p.appendChild(el); });
    row.appendChild(p); panels.push(p);
    b.onclick = () => {
      const open = p.classList.contains("hidden");
      panels.forEach(x => x.classList.add("hidden")); Object.values(buttons).forEach(x => x.classList.remove("open"));
      wide(true);
      if (open) { p.classList.remove("hidden"); b.classList.add("open"); }
      glide(open ? b : null);
    };
    p.addEventListener("click", e => { if (e.target.closest("button")) closeAll(); });
  }

  const tool = t => q(`[data-tool="${t}"]`);
  menu("projekt", "📁", "Projekt", [[$("projectName")], [$("btnProjects"), "📂 Projekte / Export"], [$("btnBvhSettings"), "📋 BVH"]]);
  menu("geschoss", "🏢", "Geschoss", [[$("floorTabs")], [q('[data-add-floor="ug"]')], [q('[data-add-floor="og"]')], [$("btnToggleUnderlay")], [$("btnClear"), "🗑 Geschoss leeren"]]);
  menu("zeichnen", "✏️", "Zeichnen", [[tool("wall")], [tool("door")], [tool("window")], [tool("note")], [$("btnWallSettings"), "↔ Wandstärke"], [$("btnTrenn"), "✂ Trennlinie"]]);
  const select = tool("select");
  select.id = "menu-select"; select.className = "tool-btn"; select.innerHTML = `<span class="ic">👆</span><span class="tx">Auswahl</span>`; select.title = "Auswahl"; select.setAttribute("aria-label", "Auswahl");
  row.appendChild(select); buttons.select = select; select.addEventListener("click", closeAll);
  const moebel = button("moebel", "🛋️", "Möbel");
  moebel.onclick = () => { closeAll(); window.__moebel.open(); };
  menu("boden", "🪵", "Boden", [[tool("pattern"), "▦ Muster"], [$("btnVerlegung"), "🪵 Verlegung"], [$("btnSumme"), "Σ Übersicht"]]);
  menu("ansicht", "👁️", "Ansicht", [[$("btnSnap"), "Raster"], [$("btnToggleDims"), "Maße"]]);

  q(".zoom-controls").appendChild($("btnUndo"));

  // Symbole zeigen, was gerade aktiv ist
  function sync() {
    const active = ["wall", "door", "window", "note"].find(t => tool(t).classList.contains("active"));
    buttons.zeichnen.querySelector(".ic").innerHTML = { wall: "🧱", door: "🚪", window: "🪟", note: "📝" }[active] || "✏️";
    buttons.zeichnen.classList.toggle("on", !!active);
    select.classList.toggle("on", select.classList.contains("active"));
    const floor = q("#floorTabs .floor-tab.active");
    const id = floor ? floor.dataset.floor.toUpperCase().replace(/^OG(\d+)/, "$1.OG").replace(/^UG(\d+)/, "$1.UG") : "EG";
    buttons.geschoss.querySelector(".ic").innerHTML = `🏢<small>${id}</small>`;
  }
  document.addEventListener("click", () => setTimeout(sync, 0), true);
  document.addEventListener("pointerdown", e => { if (!row.contains(e.target)) closeAll(); }, true);
  new MutationObserver(sync).observe($("floorTabs"), { childList: true });
  sync();
  window.dispatchEvent(new Event("resize"));
})();
