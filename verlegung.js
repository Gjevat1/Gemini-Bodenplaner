// Zusatzmodul "Verlegung": liest die Räume nur, ändert den Grundriss nicht.
(() => {
  const KEY = "verlegung_settings";
  const DEF = { pattern: "wild", angle: 0, len: 128.5, wid: 19.2, pack: 2.22, reserve: 5, gap: 0 };
  const $ = id => document.getElementById(id);
  const num = v => v.toFixed(2).replace(".", ",");
  let rooms = [], zoom = 1;

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const area = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;

  // Polygon um d cm nach innen rücken (Wandabzug)
  function inset(p, d) {
    if (!d) return p;
    const sign = Math.sign(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0));
    const edges = p.map((a, i) => {
      const b = p[(i + 1) % p.length], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      return { x: a.x - sign * dy / l * d, y: a.y + sign * dx / l * d, dx, dy };
    });
    return edges.map((e, i) => {
      const f = edges[(i + edges.length - 1) % edges.length], den = f.dx * e.dy - f.dy * e.dx;
      if (Math.abs(den) < 1e-6) return { x: e.x, y: e.y };
      const t = ((e.x - f.x) * e.dy - (e.y - f.y) * e.dx) / den;
      return { x: f.x + f.dx * t, y: f.y + f.dy * t };
    });
  }

  function clip(poly, r) {
    for (const [k, v, s] of [["x", r.x, 1], ["x", r.x + r.w, -1], ["y", r.y, 1], ["y", r.y + r.h, -1]]) {
      const out = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length], ia = (a[k] - v) * s >= 0, ib = (b[k] - v) * s >= 0;
        if (ia) out.push(a);
        if (ia !== ib) { const t = (v - a[k]) / (b[k] - a[k]); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
      });
      poly = out;
      if (!poly.length) break;
    }
    return poly;
  }

  function planks(box, o) {
    const L = o.len, W = o.wid, list = [];
    if (o.pattern === "herringbone") {
      const n = Math.ceil((box.maxX - box.minX + box.maxY - box.minY + 4 * L) / W), m = Math.ceil((box.maxX - box.minX + box.maxY - box.minY + 4 * L) / L);
      for (let i = -n; i <= n; i++) for (let j = -m; j <= m; j++) {
        const x = box.minX + i * W + j * L, y = box.minY + i * W - j * L;
        list.push({ x, y, w: L, h: W }, { x: x + L, y: y + W - L, w: W, h: L });
      }
    } else {
      for (let row = 0, y = box.minY; y < box.maxY - 0.01; row++, y += W) {
        const f = o.pattern === "half" ? (row % 2) / 2 : o.pattern === "third" ? (row % 3) / 3 : o.pattern === "cross" ? 0 : (row * 0.381966) % 1;
        for (let x = box.minX - f * L; x < box.maxX - 0.01; x += L) list.push({ x, y, w: L, h: W });
      }
    }
    return list;
  }

  function calc(roomPoly, o) {
    const a = o.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const poly = inset(roomPoly, o.gap).map(p => ({ x: p.x * c + p.y * s, y: -p.x * s + p.y * c }));
    const xs = poly.map(p => p.x), ys = poly.map(p => p.y);
    const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
    const pieces = [], offcuts = [];
    let full = 0, used = 0, newForCuts = 0, reused = 0, covered = 0;
    for (const r of planks(box, o)) {
      if (r.x >= box.maxX || r.x + r.w <= box.minX || r.y >= box.maxY || r.y + r.h <= box.minY) continue;
      const part = clip(poly, r), A = part.length ? area(part) : 0;
      if (A < 1) continue;
      covered += A;
      const px = part.map(p => p.x), py = part.map(p => p.y);
      const bw = Math.max(...px) - Math.min(...px), bh = Math.max(...py) - Math.min(...py);
      const cut = A < r.w * r.h - 1, need = r.w >= r.h ? bw : bh;
      if (!cut) full++;
      else if (o.pattern !== "herringbone" && need < o.len - 0.5) {
        offcuts.sort((u, v) => u - v);
        const i = offcuts.findIndex(l => l >= need);
        let rest;
        if (i >= 0) { rest = offcuts.splice(i, 1)[0] - need; reused++; } else { rest = o.len - need; newForCuts++; }
        if (rest >= 20) offcuts.push(rest);
      } else newForCuts++;
      if (cut) used++;
      pieces.push({ part, cut, need, wid: Math.min(bw, bh) });
    }
    const count = full + newForCuts, plankM2 = o.len * o.wid / 10000, bought = count * plankM2, net = covered / 10000;
    const packs = Math.ceil(count * (1 + o.reserve / 100) * plankM2 / o.pack - 1e-9);
    return { pieces, box, full, cuts: used, reused, count, net, bought, waste: bought - net, pct: net ? (bought - net) / net * 100 : 0, packs };
  }

  function options() {
    const v = (id, d, min) => { const n = parseFloat($(id).value); return Number.isFinite(n) && n >= min ? n : d; };
    return { pattern: $("vlPattern").value, angle: v("vlAngle", 0, -360), len: v("vlLen", DEF.len, 10), wid: v("vlWid", DEF.wid, 5),
      pack: v("vlPack", DEF.pack, 0.1), reserve: v("vlReserve", DEF.reserve, 0), gap: v("vlGap", 0, 0) };
  }

  function fill() {
    const r = rooms[$("vlRoom").value], o = { ...DEF, ...(r && load()[r.key]) };
    for (const [id, k] of [["vlPattern", "pattern"], ["vlAngle", "angle"], ["vlLen", "len"], ["vlWid", "wid"], ["vlPack", "pack"], ["vlReserve", "reserve"], ["vlGap", "gap"]]) $(id).value = o[k];
    if (r) $("vlAngle").value = r.richtung;
    update(false);
  }

  function update(save = true) {
    const r = rooms[$("vlRoom").value], cv = $("vlCanvas"), ctx = cv.getContext("2d");
    if (!r) { $("vlResult").textContent = "Kein geschlossener Raum in diesem Geschoss. Bitte zuerst Wände zeichnen."; cv.width = cv.height = 0; return; }
    const o = options();
    if (save) { const all = load(); all[r.key] = o; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} }
    const res = calc(r.poly, o), b = res.box;
    const W = $("vlView").clientWidth * zoom, k = (W - 16) / (b.maxX - b.minX), H = (b.maxY - b.minY) * k + 16;
    // Plan so drehen, dass er wie der Grundriss liegt
    const a = o.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const back = p => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c });
    const all = res.pieces.flatMap(q => q.part.map(back)), xs = all.map(p => p.x), ys = all.map(p => p.y);
    const minX = Math.min(...xs), minY = Math.min(...ys), spanX = Math.max(...xs) - minX, spanY = Math.max(...ys) - minY;
    const sc = spanX > 0 ? (W - 16) / spanX : k, dpr = Math.min(2, window.devicePixelRatio || 1), h = spanY * sc + 16;
    cv.width = W * dpr; cv.height = h * dpr; cv.style.width = W + "px"; cv.style.height = h + "px"; ctx.scale(dpr, dpr);
    const scr = p => { const q = back(p); return { x: 8 + (q.x - minX) * sc, y: 8 + (q.y - minY) * sc }; };
    for (const q of res.pieces) {
      ctx.beginPath(); q.part.map(scr).forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath();
      ctx.fillStyle = q.cut ? "#fdba74" : "#f1e0c2"; ctx.fill(); ctx.strokeStyle = "#92400e"; ctx.lineWidth = 0.7; ctx.stroke();
      if (q.cut && q.need * sc > 24 && q.wid * sc > 9) {
        const m = q.part.reduce((t, p) => ({ x: t.x + p.x / q.part.length, y: t.y + p.y / q.part.length }), { x: 0, y: 0 }), t = scr(m);
        ctx.fillStyle = "#1e293b"; ctx.font = "9px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(Math.round(q.need), t.x, t.y);
      }
    }
    const rows = [["Verlegefläche", num(res.net) + " m²"], ["Ganze Dielen", res.full], ["Zuschnitte (orange, Länge in cm)", res.cuts],
      ["davon aus Reststücken", res.reused], ["Dielen benötigt", res.count], ["Material ohne Reserve", num(res.bought) + " m²"],
      ["Verschnitt", `${num(res.waste)} m² (${num(res.pct)} %)`], [`Pakete inkl. ${o.reserve} % Reserve`, res.packs], ["Sockel", num(r.sockelCm / 100) + " lfm"]];
    $("vlResult").innerHTML = rows.map(([n, v]) => `<div><span>${n}</span><strong>${v}</strong></div>`).join("");
  }

  function open() {
    rooms = window.__planer.rooms(); zoom = 1;
    const sel = $("vlRoom"); sel.innerHTML = "";
    rooms.forEach((r, i) => sel.add(new Option(`${window.__planer.floor()} · ${r.name}`, i)));
    $("vlPanel").classList.remove("hidden"); fill();
  }

  document.head.insertAdjacentHTML("beforeend", `<style>
    #vlPanel{position:fixed;inset:0;z-index:60;background:#0f172a;color:#f8fafc;overflow-y:auto;padding:10px;font-size:13px}
    #vlPanel.hidden{display:none}
    #vlPanel .g{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px}
    #vlPanel label{display:flex;flex-direction:column;gap:2px;color:#94a3b8;font-size:11px}
    #vlPanel select,#vlPanel input{padding:7px;border-radius:6px;border:1px solid #475569;background:#1e293b;color:#f8fafc;width:100%}
    #vlPanel button{padding:7px 12px;border-radius:6px;border:1px solid #475569;background:#334155;color:#fff}
    #vlView{overflow:auto;background:#f8fafc;border-radius:8px;max-height:55vh}
    #vlResult div{display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #334155}
  </style>`);
  const field = (label, id, step = "any") => `<label>${label}<input id="${id}" type="number" inputmode="decimal" step="${step}"></label>`;
  document.body.insertAdjacentHTML("beforeend", `<div id="vlPanel" class="hidden">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong>🪵 Verlegung</strong>
      <span><button id="vlOut">−</button> <button id="vlIn">+</button> <button id="vlClose">Schließen</button></span></div>
    <div class="g"><label>Raum<select id="vlRoom"></select></label>
      <label>Verlegeart<select id="vlPattern"><option value="wild">Wilder Verband</option><option value="half">Halbversatz (Englisch)</option><option value="third">Drittelversatz</option><option value="cross">Kreuzfuge</option><option value="herringbone">Fischgrät</option></select></label>
      <label>Verlegerichtung<select id="vlAngle"><option value="0">0° waagerecht</option><option value="45">45° diagonal</option><option value="90">90° senkrecht</option><option value="135">135° diagonal</option></select></label>
      ${field("Wandabzug je Seite (cm)", "vlGap")}${field("Diele Länge (cm)", "vlLen")}${field("Diele Breite (cm)", "vlWid")}${field("m² pro Paket", "vlPack")}${field("Reserve (%)", "vlReserve")}</div>
    <div id="vlView"><canvas id="vlCanvas"></canvas></div><div id="vlResult" style="margin-top:8px"></div></div>`);
  document.querySelector(".zoom-controls").insertAdjacentHTML("beforeend", `<button id="btnVerlegung" type="button" title="Verlegung">🪵</button>`);
  $("btnVerlegung").onclick = open;
  $("vlClose").onclick = () => $("vlPanel").classList.add("hidden");
  $("vlRoom").onchange = fill;
  $("vlAngle").addEventListener("input", () => { const r = rooms[$("vlRoom").value]; if (!r) return; r.richtung = Number($("vlAngle").value); window.__planer.set(r.key, "richtung", r.richtung); });
  ["vlPattern", "vlAngle", "vlLen", "vlWid", "vlPack", "vlReserve", "vlGap"].forEach(id => $(id).onchange = () => update());
  $("vlIn").onclick = () => { zoom = Math.min(4, zoom * 1.4); update(false); };
  $("vlOut").onclick = () => { zoom = Math.max(1, zoom / 1.4); update(false); };
  window.__verlegungCalc = calc;
})();
