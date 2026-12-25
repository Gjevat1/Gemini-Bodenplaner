// Trennlinie: teilt z. B. eine Wohnküche in Bereiche, ohne eine Wand zu zeichnen
(() => {
  const T = window.__trennApi;
  const $ = id => document.getElementById(id);
  const canvas = $("planCanvas");
  let active = false, pts = [], down = null;

  document.querySelector(".toolbar").insertAdjacentHTML("beforeend", `<button id="btnTrenn" type="button">✂</button>`);
  document.head.insertAdjacentHTML("beforeend", `<style>
    #trBar{position:fixed;left:0;right:0;bottom:0;z-index:42;background:#1e293b;color:#f8fafc;border-top:2px solid #38bdf8;padding:8px 10px;font-size:13px;display:flex;flex-wrap:wrap;gap:6px}
    #trBar.hidden{display:none}
    #trBar button{padding:9px 10px;border-radius:6px;border:1px solid #475569;background:#334155;color:#fff}
  </style>`);
  document.body.insertAdjacentHTML("beforeend", `<div id="trBar" class="hidden"><div id="trText" style="flex-basis:100%"></div>
    <button id="trDone" type="button">✔ Linie fertig</button><button id="trBack" type="button">↶ Punkt</button>
    <button id="trDel" type="button">🗑 Letzte Linie</button><button id="trEnd" type="button">Schließen</button></div>`);

  const say = t => { $("trText").textContent = t; };
  const intro = "Antippen: Start an einer Wand, dann jede Ecke, Ende wieder an einer Wand.";

  // Punkt auf Wandecke, Wand oder vorhandener Linie einrasten
  function nearest(p) {
    const tol = Math.max(30, 22 / T.scale());
    const segs = T.walls().map(w => [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }])
      .concat(T.linien().flatMap(l => l.slice(1).map((q, i) => [l[i], q])));
    let corner = null, edge = null;
    for (const [a, b] of segs) {
      for (const e of [a, b]) { const d = Math.hypot(p.x - e.x, p.y - e.y); if (d <= tol && (!corner || d < corner.d)) corner = { x: e.x, y: e.y, d }; }
      const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      const q = { x: a.x + dx * t, y: a.y + dy * t }, d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d <= tol && (!edge || d < edge.d)) edge = { ...q, d };
    }
    return corner || edge;
  }

  function add(raw) {
    const prev = pts[pts.length - 1];
    let p = { x: raw.x, y: raw.y };
    // fast waagerecht/senkrecht wird gerade gezogen
    if (prev) { if (Math.abs(p.x - prev.x) < 20) p.x = prev.x; if (Math.abs(p.y - prev.y) < 20) p.y = prev.y; }
    const hit = nearest(p);
    if (!pts.length && !hit) return say("Der erste Punkt muss an einer Wand liegen.");
    if (hit) {
      // Flucht zur letzten Ecke beibehalten
      if (prev && Math.abs(hit.x - prev.x) < 20) hit.x = prev.x;
      if (prev && Math.abs(hit.y - prev.y) < 20) hit.y = prev.y;
      p = { x: hit.x, y: hit.y };
    }
    p = { x: Math.round(p.x), y: Math.round(p.y) };
    pts.push(p);
    if (hit && pts.length > 1) return finish();
    say(pts.length === 1 ? "Jetzt die nächste Ecke oder die Endwand antippen." : "Weiter antippen, bis die Linie an einer Wand endet.");
    T.render();
  }

  function finish() {
    if (pts.length < 2 || !nearest(pts[pts.length - 1])) return say("Die Linie muss an einer Wand enden.");
    T.linien().push(pts); pts = []; T.changed();
    say("Bereich getrennt. Weitere Linie zeichnen oder „Schließen“ und Belag wählen.");
  }

  function stop() { active = false; pts = []; $("trBar").classList.add("hidden"); T.render(); }
  $("btnTrenn").onclick = () => {
    document.querySelector('[data-tool="wall"]').click();
    active = true; pts = []; say(intro); $("trBar").classList.remove("hidden");
  };
  $("trDone").onclick = finish;
  $("trBack").onclick = () => { pts.pop(); T.render(); };
  $("trDel").onclick = () => { if (pts.length) pts = []; else T.linien().pop(); T.changed(); say(intro); };
  $("trEnd").onclick = stop;

  // Tippen vor der App abfangen, damit dabei keine Wand entsteht
  const eat = e => { e.stopImmediatePropagation(); e.preventDefault(); };
  document.addEventListener("pointerdown", e => { if (active && e.target === canvas) { eat(e); down = { x: e.clientX, y: e.clientY }; } }, true);
  document.addEventListener("pointermove", e => { if (active && e.target === canvas) eat(e); }, true);
  document.addEventListener("pointerup", e => {
    if (!active || e.target !== canvas) return;
    eat(e);
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
    down = null;
    const r = canvas.getBoundingClientRect();
    add(T.toWorld(e.clientX - r.left, e.clientY - r.top));
  }, true);
  // Geschoss oder Werkzeug wechseln beendet den Modus
  document.addEventListener("click", e => { if (active && e.isTrusted && e.target.closest("[data-tool], [data-floor], [data-add-floor], #menu-select")) stop(); }, true);
  $("btnClear").addEventListener("click", () => setTimeout(() => { if (!T.walls().length) { T.linien().length = 0; T.changed(); } }, 0));

  window.__trenn = {
    // Nummer der angetippten Linie oder -1
    hit(sx, sy) {
      const p = T.toWorld(sx, sy), tol = Math.max(15, 18 / T.scale());
      return T.linien().findIndex(l => l.slice(1).some((b, i) => {
        const a = l[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t) <= tol;
      }));
    },
    remove(i) { T.linien().splice(i, 1); T.changed(); },
    draw(ctx, scale) {
      ctx.save(); ctx.strokeStyle = "#0284c7"; ctx.fillStyle = "#0284c7"; ctx.lineWidth = 2.5 / scale; ctx.setLineDash([9 / scale, 6 / scale]);
      for (const l of [...T.linien(), pts]) { if (!l.length) continue; ctx.beginPath(); l.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); }
      for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 5 / scale, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
  };
  T.changed();
})();
