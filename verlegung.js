// Zusatzmodul "Verlegung": liest die Räume nur, ändert den Grundriss nicht.
(() => {
  const KEY = "verlegung_settings";
  const DEF = { pattern: "wild", angle: 0, len: 128.5, wid: 19.2, pack: 2.22, reserve: 5, gap: 0, dx: 0, dy: 0 };
  const $ = id => document.getElementById(id);
  const num = v => v.toFixed(2).replace(".", ",");
  const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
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

  // Raum auf eine Diele (konvexes Viereck) zuschneiden
  function clip(poly, quad) {
    const dir = Math.sign(quad.reduce((t, a, i) => { const b = quad[(i + 1) % 4]; return t + a.x * b.y - b.x * a.y; }, 0));
    for (let e = 0; e < 4; e++) {
      const q1 = quad[e], q2 = quad[(e + 1) % 4], out = [];
      const side = p => dir * ((q2.x - q1.x) * (p.y - q1.y) - (q2.y - q1.y) * (p.x - q1.x));
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length], sa = side(a), sb = side(b);
        if (sa >= 0) out.push(a);
        if ((sa >= 0) !== (sb >= 0)) { const t = sa / (sa - sb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
      });
      poly = out;
      if (!poly.length) break;
    }
    return poly;
  }

  function planks(box, o) {
    const L = o.len, W = o.wid, list = [];
    if (o.pattern === "chevron") {
      const cw = L * Math.SQRT1_2, h = W * Math.SQRT2, x0 = box.minX + (o.ox % (2 * cw)), y0 = box.minY + (o.oy % h);
      for (let k = -3; x0 + k * cw < box.maxX; k++) {
        const x = x0 + k * cw, up = k % 2 === 0, a = up ? 0 : cw, b = up ? cw : 0;
        for (let y = y0 - Math.ceil((cw + 2 * h) / h) * h; y < box.maxY + h; y += h)
          list.push({ pts: [{ x, y: y + a }, { x: x + cw, y: y + b }, { x: x + cw, y: y + b + h }, { x, y: y + a + h }] });
      }
    } else if (o.pattern === "herringbone") {
      const n = Math.ceil((box.maxX - box.minX + box.maxY - box.minY + 4 * L) / W), m = Math.ceil((box.maxX - box.minX + box.maxY - box.minY + 4 * L) / L);
      for (let i = -n - 8; i <= n + 8; i++) for (let j = -m - 8; j <= m + 8; j++) {
        const x = box.minX + o.ox + i * W + j * L, y = box.minY + o.oy + i * W - j * L;
        list.push({ x, y, w: L, h: W }, { x: x + L, y: y + W - L, w: W, h: L });
      }
    } else {
      const mod = (v, p) => ((v % p) + p) % p, oy = mod(o.oy, W), ox = mod(o.ox, L);
      for (let row = 0, y = box.minY + (oy > 0.01 ? oy - W : 0); y < box.maxY - 0.01; row++, y += W) {
        const f = o.pattern === "half" ? (row % 2) / 2 : o.pattern === "third" ? (row % 3) / 3 : o.pattern === "cross" ? 0 : (row * 0.381966) % 1;
        let x = box.minX + ox - f * L;
        while (x > box.minX) x -= L;
        for (; x < box.maxX - 0.01; x += L) list.push({ x, y, w: L, h: W });
      }
    }
    return list;
  }

  // Alle gewählten Räume teilen sich ein Raster, so laufen die Bahnen durch
  function calc(roomPolys, o) {
    const a = o.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const polys = roomPolys.map(r => inset(r, o.gap).map(p => ({ x: p.x * c + p.y * s, y: -p.x * s + p.y * c })));
    const xs = polys.flat().map(p => p.x), ys = polys.flat().map(p => p.y);
    const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
    const pieces = [], offcuts = [], per = polys.map(() => ({ full: 0, cuts: 0, reused: 0, count: 0, net: 0 }));
    const schraeg = o.pattern === "herringbone" || o.pattern === "chevron", voll = o.len * o.wid;
    const shift = { ...o, ox: o.dx * c + o.dy * s, oy: -o.dx * s + o.dy * c };
    for (const item of planks(box, shift)) {
      const quad = item.pts || [{ x: item.x, y: item.y }, { x: item.x + item.w, y: item.y }, { x: item.x + item.w, y: item.y + item.h }, { x: item.x, y: item.y + item.h }];
      const qx = quad.map(p => p.x), qy = quad.map(p => p.y);
      if (Math.min(...qx) >= box.maxX || Math.max(...qx) <= box.minX || Math.min(...qy) >= box.maxY || Math.max(...qy) <= box.minY) continue;
      polys.forEach((poly, room) => {
        const part = clip(poly, quad), A = part.length ? area(part) : 0;
        if (A < 1) return;
        const t = per[room];
        t.net += A / 10000;
        const px = part.map(p => p.x), py = part.map(p => p.y);
        const bw = Math.max(...px) - Math.min(...px), bh = Math.max(...py) - Math.min(...py);
        const cut = A < voll - 1;
        const need = item.pts ? Math.min(o.len, bw * Math.SQRT2) : item.w >= item.h ? bw : bh;
        if (!cut) { t.full++; t.count++; }
        else {
          t.cuts++;
          if (!schraeg && need < o.len - 0.5) {
            offcuts.sort((u, v) => u - v);
            const i = offcuts.findIndex(l => l >= need);
            let rest;
            if (i >= 0) { rest = offcuts.splice(i, 1)[0] - need; t.reused++; } else { rest = o.len - need; t.count++; }
            if (rest >= 20) offcuts.push(rest);
          } else t.count++;
        }
        pieces.push({ part, cut, need, wid: Math.min(bw, bh), room });
      });
    }
    const sum = k => per.reduce((t, r) => t + r[k], 0);
    const count = sum("count"), net = sum("net"), plankM2 = voll / 10000, bought = count * plankM2;
    const packs = Math.ceil(count * (1 + o.reserve / 100) * plankM2 / o.pack - 1e-9);
    return { pieces, per, polys, box, full: sum("full"), cuts: sum("cuts"), reused: sum("reused"), count, net, bought, waste: bought - net, pct: net ? (bought - net) / net * 100 : 0, packs };
  }

  // Verlegt wird nur, was angehakt ist
  const angehakt = () => [...document.querySelectorAll("#vlMulti input:checked")].map(i => rooms[i.value]);
  function gruppe() {
    const list = angehakt(), main = rooms[$("vlRoom").value];
    return list.includes(main) ? [main, ...list.filter(x => x !== main)] : list;
  }

  function checks(keys) {
    $("vlMulti").innerHTML = rooms.map((r, i) => `<label style="flex-direction:row;align-items:center;gap:10px;font-size:14px;color:#f8fafc;padding:6px 0"><input type="checkbox" value="${i}" style="width:20px;height:20px;flex:0 0 20px" ${keys.includes(r.key) ? "checked" : ""}>${esc(r.name)} · ${num(r.areaM2)} m²</label>`).join("");
    $("vlMulti").querySelectorAll("input").forEach(i => i.onchange = () => {
      const list = angehakt();
      if (list.length && !list.includes(rooms[$("vlRoom").value])) $("vlRoom").value = rooms.indexOf(list[0]);
      update();
    });
  }

  function options() {
    const v = (id, d, min) => { const n = parseFloat($(id).value); return Number.isFinite(n) && n >= min ? n : d; };
    return { pattern: $("vlPattern").value, angle: v("vlAngle", 0, -360), len: v("vlLen", DEF.len, 10), wid: v("vlWid", DEF.wid, 5),
      pack: v("vlPack", DEF.pack, 0.1), reserve: v("vlReserve", DEF.reserve, 0), gap: v("vlGap", 0, 0), dx: v("vlDx", 0, -10000), dy: v("vlDy", 0, -10000) };
  }

  // Einstellungen eines Raums: gelten im Fenster und im Grundriss
  function opts(r) {
    const b = r && window.__planer.belaege[r.belag], fliese = r && (r.belag === "fliesen" || b?.art === "keramik");
    return { ...DEF, ...(fliese && { pattern: "cross", len: 60, wid: 30 }), ...(r && load()[r.key]), ...(b?.len && { len: b.len, wid: b.wid }) };
  }

  function boden() {
    const box = $("vlBoden"), i = $("vlRoom").value, r = rooms[i]; box.innerHTML = "";
    if (!r) return;
    const B = window.__planer.belaege;
    box.innerHTML = `<label>Belag<select id="bdBelag"><option value="">Belag wählen …</option>${Object.entries(B).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("")}</select></label>`;
    $("bdBelag").value = r.belag;
    // Belag gilt für alle angehakten Zimmer
    const setzen = k => { for (const x of new Set([r, ...gruppe()])) window.__planer.set(x.key, "belag", k); rooms = window.__planer.rooms(); fill(); };
    $("bdBelag").onchange = e => setzen(e.target.value);
    window.__boeden?.extend(box, r, () => setzen(window.__planer.rooms().find(x => x.key === r.key).belag));
  }

  const cache = new Map();
  window.__verlegtZeichnen = (ctx, r, scale) => {
    const b = window.__planer.belaege[r.belag];
    if (!b || b.muster === "none") return false;
    const o = { ...opts(r), angle: r.richtung };
    let polys = [r.poly];
    if ((o.with || []).length > 1) {
      const g = window.__planer.rooms().filter(x => o.with.includes(x.key));
      if (g.length > 1) polys = g.map(x => x.poly);
    }
    const id = JSON.stringify([polys.map(p => p.map(q => [q.x, q.y])), o]);
    let pieces = cache.get(id);
    if (!pieces) {
      const a = o.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      pieces = calc(polys, o).pieces.map(q => q.part.map(p => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c })));
      if (cache.size > 60) cache.clear();
      cache.set(id, pieces);
    }
    ctx.save(); ctx.clip(); ctx.beginPath();
    for (const q of pieces) { q.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); }
    ctx.strokeStyle = "rgba(146,64,14,0.45)"; ctx.lineWidth = 0.8 / scale; ctx.stroke(); ctx.restore();
    return true;
  };

  function fill() {
    boden();
    const r = rooms[$("vlRoom").value], o = opts(r);
    for (const [id, k] of [["vlPattern", "pattern"], ["vlAngle", "angle"], ["vlLen", "len"], ["vlWid", "wid"], ["vlPack", "pack"], ["vlReserve", "reserve"], ["vlGap", "gap"], ["vlDx", "dx"], ["vlDy", "dy"]]) $(id).value = o[k];
    if (r) $("vlAngle").value = r.richtung;
    checks(r ? [r.key, ...(o.with || [])] : []);
    update(false);
  }

  function update(save = true) {
    const group = gruppe(), r = group[0], cv = $("vlCanvas"), ctx = cv.getContext("2d");
    if (!r) {
      $("vlResult").textContent = rooms.length ? "Bitte mindestens ein Zimmer anhaken." : "Kein geschlossener Raum in diesem Geschoss. Bitte zuerst Wände zeichnen.";
      $("vlEdges").textContent = ""; cv.width = cv.height = 0; cv.style.width = cv.style.height = "0px"; return;
    }
    const o = options();
    if (save) {
      const all = load(), keys = group.map(x => x.key);
      // nicht mehr angehakte Räume aus der Gruppe nehmen
      for (const x of rooms) if (!keys.includes(x.key) && all[x.key] && (all[x.key].with || []).some(k => keys.includes(k))) all[x.key].with = [x.key];
      for (const k of keys) all[k] = { ...o, with: keys };
      for (const x of group) if (x.richtung !== o.angle) { x.richtung = o.angle; window.__planer.set(x.key, "richtung", o.angle); }
      try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {}
      window.__moebelApi.render();
    }
    const res = calc(group.map(x => x.poly), o), b = res.box;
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
      if (q.cut && (zoom > 1.5 || !["herringbone", "chevron"].includes(o.pattern)) && q.need * sc > 24 && q.wid * sc > 9) {
        const m = q.part.reduce((t, p) => ({ x: t.x + p.x / q.part.length, y: t.y + p.y / q.part.length }), { x: 0, y: 0 }), t = scr(m);
        ctx.fillStyle = "#1e293b"; ctx.font = "9px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(Math.round(q.need), t.x, t.y);
      }
    }
    // Raumumrisse und Namen über den Gesamtplan legen
    res.polys.forEach((poly, i) => {
      ctx.beginPath(); poly.map(scr).forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath();
      ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2; ctx.stroke();
      if (group.length > 1) {
        const t = poly.map(scr), m = { x: t.reduce((u, p) => u + p.x, 0) / t.length, y: t.reduce((u, p) => u + p.y, 0) / t.length };
        ctx.font = "700 12px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = 4; ctx.strokeStyle = "#fff"; ctx.strokeText(group[i].name, m.x, m.y); ctx.fillStyle = "#0f172a"; ctx.fillText(group[i].name, m.x, m.y);
      }
    });
    const rows = [["Verlegefläche", num(res.net) + " m²"], ["Ganze Dielen", res.full], ["Zuschnitte (orange, Länge in cm)", res.cuts],
      ["davon aus Reststücken", res.reused], ["Dielen benötigt", res.count], ["Material ohne Reserve", num(res.bought) + " m²"],
      ["Verschnitt", `${num(res.waste)} m² (${num(res.pct)} %)`], [`Pakete inkl. ${o.reserve} % Reserve`, res.packs], ["Sockel", num(group.reduce((t, x) => t + x.sockelCm, 0) / 100) + " lfm"]];
    if (group.length > 1) group.forEach((x, i) => rows.push([`↳ ${esc(x.name)}: ${num(res.per[i].net)} m²`, `${res.per[i].count} Stück`]));
    $("vlResult").innerHTML = rows.map(([n, v]) => `<div><span>${n}</span><strong>${v}</strong></div>`).join("");
    edges(res, o);
  }

  // Breite der Randreihen (nur gerade Verlegung bei 0° oder 90°)
  function edges(res, o) {
    const el = $("vlEdges");
    if (o.pattern === "herringbone" || o.pattern === "chevron") { el.textContent = "Fischgrät: verschieben mit den Pfeilen."; return; }
    if (o.angle % 90) { el.textContent = "Diagonal: Randbreiten bitte im Plan prüfen."; return; }
    const a = o.angle * Math.PI / 180, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)), b = res.box;
    const mod = (v, p) => ((v % p) + p) % p;
    const pair = (shift, size, span) => { const f = mod(shift, size), l = mod(span - f, size); return [f < 0.05 || f > size - 0.05 ? size : f, l < 0.05 || l > size - 0.05 ? size : l]; };
    const cm = v => String(Math.round(v * 10) / 10).replace(".", ",") + " cm";
    const [u, d] = pair(-o.dx * s + o.dy * c, o.wid, b.maxY - b.minY);
    let text = c ? `Rand oben ${cm(u)} · unten ${cm(d)}` : `Rand rechts ${cm(u)} · links ${cm(d)}`;
    if (o.pattern === "cross") {
      const [l, r] = pair(o.dx * c + o.dy * s, o.len, b.maxX - b.minX);
      text += c ? ` · links ${cm(l)} · rechts ${cm(r)}` : ` · oben ${cm(l)} · unten ${cm(r)}`;
    }
    el.textContent = text;
  }

  function move(x, y) {
    const step = Number($("vlStep").value);
    $("vlDx").value = (parseFloat($("vlDx").value) || 0) + x * step;
    $("vlDy").value = (parseFloat($("vlDy").value) || 0) + y * step;
    update();
  }

  // Beide gegenüberliegenden Randreihen gleich breit, möglichst nicht schmaler als eine halbe Diele
  function center() {
    const r = rooms[$("vlRoom").value], o = options();
    if (!r || o.pattern === "herringbone" || o.pattern === "chevron") return;
    const box = calc(gruppe().map(x => x.poly), o).box, a = o.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const half = (span, size) => { let rest = span % size; if (rest < 0.05 || rest > size - 0.05) return 0; return (size + rest) / 2; };
    const py = half(box.maxY - box.minY, o.wid), px = o.pattern === "cross" ? half(box.maxX - box.minX, o.len) : 0;
    $("vlDx").value = +(px * c - py * s).toFixed(2);
    $("vlDy").value = +(px * s + py * c).toFixed(2);
    update();
  }

  function open(key) {
    rooms = window.__planer.rooms(); zoom = 1;
    const sel = $("vlRoom"); sel.innerHTML = "";
    rooms.forEach((r, i) => sel.add(new Option(`${r.name} · ${num(r.areaM2)} m²`, i)));
    const want = typeof key === "string" ? key : window.__planer.lastKey, found = rooms.findIndex(r => r.key === want);
    const holz = rooms.findIndex(r => !["fliesen", "teppich"].includes(r.belag));
    const passt = found >= 0 && (typeof key === "string" || !["fliesen", "teppich"].includes(rooms[found].belag));
    sel.value = passt ? found : Math.max(0, holz);
    $("vlPanel").classList.remove("hidden"); fill();
  }

  document.head.insertAdjacentHTML("beforeend", `<style>
    #vlPanel{position:fixed;inset:0;z-index:60;touch-action:pan-y pinch-zoom;overscroll-behavior:contain;padding-bottom:80px !important;background:#0f172a;color:#f8fafc;overflow-y:auto;padding:10px;font-size:13px}
    #vlPanel.hidden{display:none}
    #vlPanel .g{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px}
    #vlPanel label{display:flex;flex-direction:column;gap:2px;color:#94a3b8;font-size:11px}
    #vlPanel select,#vlPanel input{padding:7px;border-radius:6px;border:1px solid #475569;background:#1e293b;color:#f8fafc;width:100%}
    #vlPanel button{padding:7px 12px;border-radius:6px;border:1px solid #475569;background:#334155;color:#fff}
    #vlView{overflow:auto;background:#f8fafc;border-radius:8px;max-height:50vh}
    #vlResult div{display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #334155}
  </style>`);
  const field = (label, id, step = "any") => `<label>${label}<input id="${id}" type="number" inputmode="decimal" step="${step}"></label>`;
  document.body.insertAdjacentHTML("beforeend", `<div id="vlPanel" class="hidden">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong>🪵 Verlegung</strong>
      <span><button id="vlOut">−</button> <button id="vlIn">+</button> <button id="vlClose">Schließen</button></span></div>
    <details id="vlGroup" open style="margin-bottom:8px"><summary style="padding:6px 0;font-weight:700">Zimmer auswählen</summary><div id="vlMulti"></div></details>
    <div id="vlBoden" style="margin-bottom:8px"></div>
    <div class="g"><select id="vlRoom" hidden></select>
      <label>Verlegeart<select id="vlPattern"><option value="wild">Wilder Verband</option><option value="half">Halbversatz (Englisch)</option><option value="third">Drittelversatz</option><option value="cross">Kreuzfuge</option><option value="herringbone">Fischgrät klassisch</option><option value="chevron">Fischgrät französisch</option></select></label>
      <label>Verlegerichtung<select id="vlAngle"><option value="0">0° waagerecht</option><option value="45">45° diagonal</option><option value="90">90° senkrecht</option><option value="135">135° diagonal</option></select></label>
      ${field("Wandabzug je Seite (cm)", "vlGap")}${field("Diele Länge (cm)", "vlLen")}${field("Diele Breite (cm)", "vlWid")}${field("m² pro Paket", "vlPack")}${field("Reserve (%)", "vlReserve")}</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px">
      <button id="vlLeft">◀</button><button id="vlUp">▲</button><button id="vlDown">▼</button><button id="vlRight">▶</button>
      <select id="vlStep" style="width:auto"><option value="1">1 cm</option><option value="0.5">0,5 cm</option><option value="5">5 cm</option></select>
      <button id="vlCenter">Mittig ausrichten</button><input id="vlDx" type="hidden"><input id="vlDy" type="hidden"></div>
    <div id="vlEdges" style="margin-bottom:6px;font-weight:700"></div>
    <div id="vlView"><canvas id="vlCanvas"></canvas></div><div id="vlResult" style="margin-top:8px"></div></div>`);
  document.querySelector(".zoom-controls").insertAdjacentHTML("beforeend", `<button id="btnVerlegung" type="button" title="Verlegung">🪵</button>`);
  $("btnVerlegung").onclick = () => open();
  window.__verlegungOpen = open;
  $("vlLeft").onclick = () => move(-1, 0); $("vlRight").onclick = () => move(1, 0);
  $("vlUp").onclick = () => move(0, -1); $("vlDown").onclick = () => move(0, 1);
  $("vlCenter").onclick = center;
  $("vlClose").onclick = () => $("vlPanel").classList.add("hidden");
  $("vlRoom").onchange = fill;
  $("vlAngle").addEventListener("input", () => { const r = rooms[$("vlRoom").value]; if (!r) return; r.richtung = Number($("vlAngle").value); window.__planer.set(r.key, "richtung", r.richtung); });
  ["vlPattern", "vlAngle", "vlLen", "vlWid", "vlPack", "vlReserve", "vlGap"].forEach(id => $(id).onchange = () => update());
  $("vlIn").onclick = () => { zoom = Math.min(4, zoom * 1.4); update(false); };
  $("vlOut").onclick = () => { zoom = Math.max(1, zoom / 1.4); update(false); };
  window.__verlegungCalc = calc;
})();
