// Eine Menüreihe mit Symbolen. Die vorhandenen Knöpfe werden nur umgehängt, ihre Funktion bleibt.
(() => {
  const $ = id => document.getElementById(id);
  const q = s => document.querySelector(s);
  document.head.insertAdjacentHTML("beforeend", `<style>
    .app-header,.floor-bar,.toolbar,.metrics-bar{display:none !important}
    #menuRow{display:flex;gap:4px;padding:5px 6px;background:#1e293b;border-bottom:1px solid #334155;position:relative;z-index:35}
    #menuRow>button{flex:1;height:44px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:20px;line-height:1;padding:0}
    #menuRow>button small{display:block;font-size:10px;font-weight:700;margin-top:1px}
    #menuRow>button.on{background:#f97316;border-color:#f97316}
    #menuRow>button.open{outline:2px solid #38bdf8}
    .menu-panel{position:absolute;top:100%;left:6px;right:6px;display:flex;flex-wrap:wrap;gap:6px;padding:10px;background:#1e293b;border:1px solid #475569;border-radius:0 0 12px 12px;box-shadow:0 10px 24px rgba(0,0,0,.45);max-height:60vh;overflow-y:auto}
    .menu-panel.hidden{display:none}
    .menu-panel button{flex:1 1 40%;min-height:42px;margin:0;border-radius:8px;border:1px solid #475569;background:#334155;color:#fff;font-size:14px;font-weight:600}
    .menu-panel button.active,.menu-panel button.toggle-active{background:#f97316;border-color:#f97316}
    .menu-panel button.danger{background:#7f1d1d}
    .menu-panel #projectName{flex:1 1 100%;padding:10px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:15px}
    .menu-panel .floor-tabs{flex:1 1 100%;flex-wrap:wrap}
  </style>`);

  const row = document.createElement("div"); row.id = "menuRow";
  q(".app-header").before(row);
  const panels = [], buttons = {};
  const closeAll = () => { panels.forEach(p => p.classList.add("hidden")); Object.values(buttons).forEach(b => b.classList.remove("open")); };
  function button(id, icon, title) {
    const b = document.createElement("button");
    b.type = "button"; b.id = "menu-" + id; b.innerHTML = icon; b.title = title; b.setAttribute("aria-label", title);
    row.appendChild(b); buttons[id] = b; return b;
  }
  function menu(id, icon, title, items) {
    const b = button(id, icon, title), p = document.createElement("div");
    p.className = "menu-panel hidden"; p.id = "panel-" + id;
    items.filter(Boolean).forEach(([el, label]) => { if (label) el.textContent = label; p.appendChild(el); });
    row.appendChild(p); panels.push(p);
    b.onclick = () => { const open = p.classList.contains("hidden"); closeAll(); if (open) { p.classList.remove("hidden"); b.classList.add("open"); } };
    p.addEventListener("click", e => { if (e.target.closest("button")) closeAll(); });
  }

  const tool = t => q(`[data-tool="${t}"]`);
  menu("projekt", "📁", "Projekt", [[$("projectName")], [$("btnProjects"), "📂 Projekte / Export"], [$("btnBvhSettings"), "📋 BVH"]]);
  menu("geschoss", "🏢", "Geschoss", [[$("floorTabs")], [q('[data-add-floor="ug"]')], [q('[data-add-floor="og"]')], [$("btnToggleUnderlay")], [$("btnClear"), "🗑 Geschoss leeren"]]);
  menu("zeichnen", "✏️", "Zeichnen", [[tool("wall")], [tool("door")], [tool("window")], [tool("note")], [$("btnWallSettings"), "↔ Wandstärke"], [$("btnTrenn"), "✂ Trennlinie"]]);
  const select = tool("select");
  select.id = "menu-select"; select.className = "tool-btn"; select.textContent = "👆"; select.title = "Auswahl"; select.setAttribute("aria-label", "Auswahl");
  row.appendChild(select); buttons.select = select; select.addEventListener("click", closeAll);
  menu("boden", "🪵", "Boden", [[tool("pattern"), "▦ Muster"], [$("btnVerlegung"), "🪵 Verlegung"], [$("btnSumme"), "Σ Übersicht"]]);
  menu("ansicht", "👁️", "Ansicht", [[$("btnSnap"), "Raster"], [$("btnToggleDims"), "Maße"]]);

  q(".zoom-controls").appendChild($("btnUndo"));

  // Symbole zeigen, was gerade aktiv ist
  function sync() {
    const active = ["wall", "door", "window", "note"].find(t => tool(t).classList.contains("active"));
    buttons.zeichnen.innerHTML = { wall: "🧱", door: "🚪", window: "🪟", note: "📝" }[active] || "✏️";
    buttons.zeichnen.classList.toggle("on", !!active);
    select.classList.toggle("on", select.classList.contains("active"));
    const floor = q("#floorTabs .floor-tab.active");
    const id = floor ? floor.dataset.floor.toUpperCase().replace(/^OG(\d+)/, "$1.OG").replace(/^UG(\d+)/, "$1.UG") : "EG";
    buttons.geschoss.innerHTML = `🏢<small>${id}</small>`;
  }
  document.addEventListener("click", () => setTimeout(sync, 0), true);
  document.addEventListener("pointerdown", e => { if (!row.contains(e.target)) closeAll(); }, true);
  new MutationObserver(sync).observe($("floorTabs"), { childList: true });
  sync();
  window.dispatchEvent(new Event("resize"));
})();
