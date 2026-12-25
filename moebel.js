// Zusatzmodul: Möbel je Zimmer (Maße in cm)
(() => {
  const M = window.__moebelApi;
  const K = { // Typ: [Name, Länge, Tiefe]
    wanne: ["Badewanne", 170, 75], dusche: ["Duschkabine", 90, 90], wb: ["Waschbecken", 60, 45], wc: ["WC", 40, 65], wm: ["Waschmaschine", 60, 60],
    zeile: ["Küchenzeile", 240, 60], herd: ["Herd", 60, 60], spuele: ["Spüle", 80, 60], kuehl: ["Kühlschrank", 60, 65], tisch: ["Esstisch", 140, 80], stuhl: ["Stuhl", 45, 45],
    sofa: ["Sofa", 220, 90], sessel: ["Sessel", 80, 85], couch: ["Couchtisch", 110, 60], tv: ["TV-Möbel", 160, 40], regal: ["Regal", 100, 35],
    bett: ["Doppelbett", 180, 200], einzel: ["Einzelbett", 90, 200], schrank: ["Schrank", 200, 60], kommode: ["Kommode", 100, 45], nacht: ["Nachttisch", 45, 40], schreib: ["Schreibtisch", 140, 70]
  };
  const GRUPPEN = [
    ["Bad / WC", /bad|wc|dusch/i, ["wanne", "dusche", "wb", "wc", "wm"]],
    ["Küche", /küche|kueche|essen/i, ["zeile", "herd", "spuele", "kuehl", "tisch", "stuhl"]],
    ["Wohnzimmer", /wohn|wz/i, ["sofa", "sessel", "couch", "tv", "regal"]],
    ["Schlaf- / Kinderzimmer", /schlaf|schlz|kinder/i, ["bett", "einzel", "schrank", "kommode", "nacht", "schreib"]]
  ];
  const $ = id => document.getElementById(id);
  const canvas = $("planCanvas");
  let sel = null, drag = null;

  document.head.insertAdjacentHTML("beforeend", `<style>
    #mbBar{position:fixed;left:0;right:0;bottom:0;z-index:41;background:#1e293b;color:#f8fafc;border-top:2px solid #f97316;padding:8px 10px;font-size:13px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
    #mbBar.hidden{display:none}
    #mbBar input{width:64px;padding:6px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#f8fafc}
    #mbBar button,#bdCard .mb{padding:7px 10px;border-radius:6px;border:1px solid #475569;background:#334155;color:#fff;margin:2px}
  </style>`);
  document.body.insertAdjacentHTML("beforeend", `<div id="mbBar" class="hidden"><strong id="mbName" style="flex-basis:100%"></strong>
    <label>L <input id="mbW" type="number" inputmode="numeric"></label><label>T <input id="mbH" type="number" inputmode="numeric"></label> cm
    <button id="mbRot" type="button">⟳ 45°</button><button id="mbDel" type="button">🗑</button><button id="mbOk" type="button">Fertig</button></div>`);

  function select(item) {
    sel = item;
    $("mbBar").classList.toggle("hidden", !item);
    if (item) { $("mbName").textContent = item.name; $("mbW").value = item.w; $("mbH").value = item.h; }
    M.render();
  }

  // Auswahlliste in der Zimmerkarte
  function extend(card, room, close) {
    const passend = GRUPPEN.filter(g => g[1].test(room.name));
    const buttons = g => g[2].map(t => `<button type="button" class="mb" data-t="${t}">${K[t][0]}</button>`).join("");
    const block = g => `<div style="margin-top:6px"><small>${g[0]}</small><br>${buttons(g)}</div>`;
    const rest = GRUPPEN.filter(g => !passend.includes(g));
    card.insertAdjacentHTML("beforeend", `<div style="margin-top:8px"><strong>Möbel</strong>${passend.map(block).join("")}
      ${passend.length ? `<details style="margin-top:6px"><summary>Alle anderen Möbel</summary>${rest.map(block).join("")}</details>` : rest.map(block).join("")}</div>`);
    card.querySelectorAll("[data-t]").forEach(b => b.onclick = () => {
      const [name, w, h] = K[b.dataset.t], n = room.poly.length;
      const c = room.poly.reduce((s, p) => ({ x: s.x + p.x / n, y: s.y + p.y / n }), { x: 0, y: 0 });
      const item = { id: "m" + Date.now(), name, x: Math.round(c.x), y: Math.round(c.y), w, h, rot: 0 };
      M.list().push(item); M.save(); close(); select(item);
    });
  }

  function draw(ctx, scale) {
    for (const m of M.list()) {
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.rot * Math.PI / 180);
      ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.strokeStyle = m === sel ? "#f97316" : "#334155"; ctx.lineWidth = (m === sel ? 3 : 1.5) / scale;
      ctx.fillRect(-m.w / 2, -m.h / 2, m.w, m.h); ctx.strokeRect(-m.w / 2, -m.h / 2, m.w, m.h);
      // Strich markiert die Rückseite
      ctx.beginPath(); ctx.moveTo(-m.w / 2, -m.h / 2 + 6); ctx.lineTo(m.w / 2, -m.h / 2 + 6); ctx.stroke();
      if (m.rot % 360 > 90 && m.rot % 360 < 270) ctx.rotate(Math.PI);
      ctx.fillStyle = "#0f172a"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `600 ${Math.min(14, m.h / 3, m.w / (m.name.length * 0.6))}px sans-serif`; ctx.fillText(m.name, 0, 3);
      ctx.restore();
    }
  }

  const world = e => { const r = canvas.getBoundingClientRect(); return M.toWorld(e.clientX - r.left, e.clientY - r.top); };
  function hit(p) {
    return [...M.list()].reverse().find(m => {
      const a = -m.rot * Math.PI / 180, dx = p.x - m.x, dy = p.y - m.y;
      return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= m.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= m.h / 2;
    });
  }

  // Ziehen: vor der App abfangen, damit nicht gleichzeitig der Plan verschoben wird
  const stop = e => { e.stopImmediatePropagation(); e.preventDefault(); };
  document.addEventListener("pointerdown", e => {
    if (e.target !== canvas || drag || !M.selecting()) return;
    const p = world(e), m = hit(p);
    if (!m) { if (sel) select(null); return; }
    stop(e); drag = { m, id: e.pointerId, dx: m.x - p.x, dy: m.y - p.y };
    canvas.setPointerCapture(e.pointerId); $("bdCard").classList.add("hidden"); M.unselectRoom(); select(m);
  }, true);
  document.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    stop(e); const p = world(e);
    drag.m.x = Math.round(p.x + drag.dx); drag.m.y = Math.round(p.y + drag.dy); M.render();
  }, true);
  for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, e => {
    if (!drag || e.pointerId !== drag.id) return;
    stop(e); drag = null; M.save();
  }, true);

  const size = (key, el) => { const v = Number(el.value); if (sel && v >= 10 && v <= 1000) { sel[key] = v; M.save(); M.render(); } };
  $("mbW").oninput = e => size("w", e.target);
  $("mbH").oninput = e => size("h", e.target);
  $("mbRot").onclick = () => { if (sel) { sel.rot = (sel.rot + 45) % 360; M.save(); M.render(); } };
  $("mbDel").onclick = () => { const l = M.list(), i = l.indexOf(sel); if (i >= 0) l.splice(i, 1); M.save(); select(null); };
  $("mbOk").onclick = () => select(null);
  document.querySelectorAll("[data-tool], [data-floor], [data-add-floor], .floor-bar, #btnSumme, #btnVerlegung, #btnUndo, #btnClear").forEach(el => el.addEventListener("click", () => select(null)));

  window.__moebel = { draw, extend };
  M.render();
})();
