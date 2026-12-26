// Möbel: farbige Symbole zum Antippen, im Plan als Strichzeichnung von oben (Maße in cm)
(() => {
  const M = window.__moebelApi;
  // Symbol-Nr.: [Name, Breite, Tiefe, Zeichnung, Variante]
  const K = {
    0: ["3er-Sofa", 220, 90, "sofa", 3], 1: ["Ecksofa", 240, 180, "ecksofa"], 2: ["2er-Sofa", 160, 90, "sofa", 2], 3: ["Sessel", 90, 85, "sofa", 1], 4: ["Relaxsessel", 85, 95, "sofa", 1],
    5: ["Couchtisch rund", 90, 90, "rund"], 6: ["Couchtisch", 110, 60, "tisch"], 7: ["Glastisch rund", 80, 80, "rund"], 8: ["Beistelltisch", 50, 50, "tisch"], 9: ["Runder Esstisch", 160, 160, "rundtisch"],
    10: ["Esstisch 8 Stühle", 220, 180, "esstisch", 3], 11: ["Doppelbett", 180, 200, "bett", 2], 12: ["Einzelbett", 90, 200, "bett", 1], 13: ["Etagenbett", 100, 200, "etage"],
    14: ["Schrank", 120, 60, "schrank"], 15: ["Spiegelschrank", 150, 60, "schrank"], 16: ["Kommode", 100, 45, "laden"], 17: ["Nachttisch", 45, 40, "nacht"], 18: ["TV-Möbel", 160, 40, "tv"], 19: ["Regal", 60, 35, "regal"],
    20: ["Küchenzeile", 240, 60, "zeile"], 21: ["Spüle", 100, 60, "spuele"], 22: ["Kühlschrank", 60, 65, "kuehl"], 23: ["Herd", 60, 60, "herd"], 24: ["Geschirrspüler", 60, 60, "gs"], 25: ["Dunstabzug", 60, 50, "haube"],
    26: ["Sideboard", 120, 40, "laden"], 27: ["Kücheninsel", 180, 110, "insel"], 28: ["Hochschrank", 60, 60, "kuehl"],
    29: ["WC", 40, 65, "wc"], 30: ["Waschtisch", 80, 50, "wb"], 31: ["Duschkabine", 90, 90, "dusche"], 32: ["Badewanne", 170, 75, "wanne"], 33: ["Eckwanne", 140, 140, "eckwanne"],
    34: ["Spiegelkommode", 90, 45, "laden"], 35: ["Spiegel", 80, 5, "flach"], 36: ["Waschmaschine", 60, 60, "wm"], 37: ["Trockner", 60, 60, "wm"], 38: ["Badregal", 60, 35, "regal"],
    39: ["Pflanze", 45, 45, "pflanze"], 40: ["Palme", 70, 70, "pflanze"], 41: ["Grünpflanze", 55, 55, "pflanze"], 42: ["Buchs", 40, 40, "pflanze"], 43: ["Bücherregal", 100, 35, "regal"], 44: ["Anrichte", 120, 45, "schrank"],
    45: ["Garderobe", 45, 45, "staender"], 46: ["Wandboard", 90, 25, "tisch"], 47: ["Stehlampe", 40, 40, "lampe"], 48: ["Tischlampe", 30, 30, "lampe"], 49: ["Bild", 100, 5, "flach"], 50: ["Kübelpflanze", 45, 45, "pflanze"],
    51: ["Schreibtisch mit Stuhl", 160, 130, "buero"], 52: ["Schreibtisch", 140, 70, "pult"], 53: ["Bürostuhl", 60, 60, "stuhl"], 54: ["Aktenschrank", 45, 60, "laden"], 55: ["Tresor", 50, 50, "tresor"], 56: ["Rollcontainer", 45, 55, "laden"],
    57: ["Sitzsack", 90, 90, "rund"], 58: ["Hocker", 55, 55, "rund"], 59: ["Teppich", 200, 140, "teppich"], 60: ["Heizkörper", 100, 12, "heizung"], 70: ["Heizkörper breit", 160, 12, "heizung"],
    67: ["Treppe", 100, 260, "treppe"], 68: ["Kamin", 90, 50, "kamin"], 69: ["Schornstein", 50, 50, "schacht"]
  };
  const GRUPPEN = [
    ["Wohnen", /wohn|wz/i, [0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 26, 43, 44, 47, 59, 57, 58, 68]],
    ["Küche / Essen", /küche|kueche|essen/i, [20, 21, 23, 22, 24, 25, 27, 28, 10, 9]],
    ["Schlafen / Kind", /schlaf|schlz|kinder/i, [11, 12, 13, 14, 15, 16, 17, 34, 48]],
    ["Bad / WC", /bad|wc|dusch/i, [29, 30, 31, 32, 33, 36, 37, 38, 35]],
    ["Büro", /büro|buero|arbeit/i, [52, 51, 53, 54, 56, 55]],
    ["Sonstiges", /flur|vorraum|gang/i, [45, 46, 39, 40, 41, 42, 50, 49, 60, 70, 67, 69]]
  ];
  const $ = id => document.getElementById(id);
  const canvas = $("planCanvas");
  let sel = null, drag = null, tab = 0;

  document.head.insertAdjacentHTML("beforeend", `<style>
    #mbBar,#mbPick{position:fixed;left:0;right:0;bottom:0;background:#1e293b;color:#f8fafc;border-top:2px solid #f97316;padding:8px 10px;font-size:13px}
    #mbBar{z-index:41;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
    #mbPick{z-index:43;max-height:55vh;overflow-y:auto;border-radius:12px 12px 0 0}
    #mbBar.hidden,#mbPick.hidden{display:none}
    #mbBar input{width:64px;padding:6px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#f8fafc}
    #mbBar button,#mbPick .tab,#mbClose,#bdCard .mbAll{padding:7px 10px;border-radius:6px;border:1px solid #475569;background:#334155;color:#fff}
    #mbPick .tab.on{background:#f97316}
    .mbGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;margin-top:8px}
    .mbIcon{aspect-ratio:1;border:1px solid #cbd5e1;border-radius:10px;background-color:#fff!important;background-image:url(moebel-icons.png)!important;background-size:1000% 800%!important;padding:0;cursor:pointer}
  </style>`);
  document.body.insertAdjacentHTML("beforeend", `<div id="mbBar" class="hidden"><strong id="mbName" style="flex-basis:100%"></strong>
    <label>B <input id="mbW" type="number" inputmode="numeric"></label><label>T <input id="mbH" type="number" inputmode="numeric"></label> cm
    <button id="mbRot" type="button">⟳ 45°</button><button id="mbDel" type="button">🗑</button><button id="mbOk" type="button">Fertig</button></div>
    <div id="mbPick" class="hidden"></div>`);

  const icon = n => `<button type="button" class="mbIcon" data-t="${n}" title="${K[n][0]}" aria-label="${K[n][0]}" style="background-position:${(n % 10) * 100 / 9}% ${Math.floor(n / 10) * 100 / 7}%"></button>`;

  function select(item) {
    sel = item;
    $("mbBar").classList.toggle("hidden", !item);
    if (item) { $("mbName").textContent = item.name; $("mbW").value = item.w; $("mbH").value = item.h; }
    M.render();
  }

  function insert(t, pos) {
    const [name, w, h] = K[t];
    window.__ansicht?.neuesMoebel();
    if (!M.selecting()) document.querySelector('[data-tool="select"]').click();
    const item = { id: "m" + Date.now(), t: Number(t), name, x: Math.round(pos.x), y: Math.round(pos.y), w, h, rot: 0 };
    M.list().push(item); M.save(); $("mbPick").classList.add("hidden"); select(item);
  }

  // Auswahlfenster aus dem ☰-Menü; ohne Zimmer landet das Möbel in der Bildmitte
  function open(pos, start) {
    if (start !== undefined) tab = start;
    select(null); $("bdCard").classList.add("hidden"); M.unselectRoom();
    const box = $("mbPick");
    box.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:4px">${GRUPPEN.map((g, i) => `<button type="button" class="tab ${i === tab ? "on" : ""}" data-g="${i}">${g[0]}</button>`).join("")}<button type="button" id="mbClose">✕</button></div><div class="mbGrid">${GRUPPEN[tab][2].map(icon).join("")}</div>`;
    box.classList.remove("hidden");
    box.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { tab = Number(b.dataset.g); open(pos); });
    $("mbClose").onclick = () => box.classList.add("hidden");
    box.querySelectorAll("[data-t]").forEach(b => b.onclick = () => {
      const r = canvas.getBoundingClientRect();
      insert(b.dataset.t, pos || M.toWorld(r.width / 2, r.height / 3));
    });
  }

  // Symbole in der Zimmerkarte
  function extend(card, room, close) {
    const found = GRUPPEN.findIndex(g => g[1].test(room.name)), g = found < 0 ? 0 : found, n = room.poly.length;
    const c = room.poly.reduce((s, p) => ({ x: s.x + p.x / n, y: s.y + p.y / n }), { x: 0, y: 0 });
    card.insertAdjacentHTML("beforeend", `<div style="margin-top:8px"><strong>Möbel</strong><div class="mbGrid">${GRUPPEN[g][2].map(icon).join("")}</div><button type="button" class="mbAll" style="margin-top:8px">Alle Möbel</button></div>`);
    card.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { close(); insert(b.dataset.t, c); });
    card.querySelector(".mbAll").onclick = () => { close(); open(c, g); };
  }

  // ---------- Strichzeichnungen von oben; Rückseite ist oben ----------
  function symbol(ctx, type, v, w, h) {
    const x = -w / 2, y = -h / 2;
    const R = (a, b, c, d, r = 0) => { ctx.beginPath(); if (r && ctx.roundRect) ctx.roundRect(a, b, c, d, Math.max(0, Math.min(r, c / 2, d / 2))); else ctx.rect(a, b, c, d); ctx.fill(); ctx.stroke(); };
    const E = (a, b, rx, ry = rx) => { ctx.beginPath(); ctx.ellipse(a, b, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
    const L = (...p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); };
    const chair = (cx, cy, rot, s = 45) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); R(-s / 2, -s / 2, s, s, 8); L(-s / 2, -s / 2 + 8, s / 2, -s / 2 + 8); ctx.restore(); };
    const burners = (a, b, c, d) => { for (const i of [0.28, 0.72]) for (const j of [0.3, 0.72]) { const r = Math.min(c, d) * 0.17; E(a + c * i, b + d * j, r); E(a + c * i, b + d * j, r * 0.5); } };
    const basin = (a, b, c, d) => { R(a, b, c, d, 8); E(a + c / 2, b + d * 0.55, 3); L(a + c / 2, b - 4, a + c / 2, b + d * 0.3); };
    switch (type) {
      case "sofa": { const arm = Math.min(18, w * 0.18), back = h * 0.22, s = (w - 2 * arm) / v; R(x, y, w, h, 10); R(x, y, w, back, 6); R(x, y + back, arm, h - back, 6); R(x + w - arm, y + back, arm, h - back, 6); for (let i = 0; i < v; i++) R(x + arm + i * s, y + back, s, h - back - 4, 6); break; }
      case "ecksofa": { const d = Math.min(w, h) * 0.48, back = d * 0.22; ctx.beginPath(); [[x, y], [x + w, y], [x + w, y + d], [x + d, y + d], [x + d, y + h], [x, y + h]].forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.fill(); ctx.stroke(); L(x + back, y + h, x + back, y + back, x + w, y + back); L(x + d, y + back, x + d, y + d); L(x + (w + d) / 2, y + back, x + (w + d) / 2, y + d); L(x + back, y + d, x + d, y + d); break; }
      case "tisch": R(x, y, w, h, 4); R(x + 6, y + 6, w - 12, h - 12, 3); break;
      case "rund": E(0, 0, w / 2, h / 2); E(0, 0, w * 0.38, h * 0.38); break;
      case "rundtisch": for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; chair(Math.sin(a) * w * 0.34, -Math.cos(a) * h * 0.34, a, w * 0.28); } E(0, 0, w * 0.32, h * 0.32); break;
      case "esstisch": { const s = Math.min(45, w / (v + 1), h * 0.28); for (let i = 0; i < v; i++) { const cx = x + w * 0.18 + (w * 0.64) * (i + 0.5) / v; chair(cx, y + s / 2, 0, s); chair(cx, y + h - s / 2, Math.PI, s); } chair(x + s / 2, 0, -Math.PI / 2, s); chair(x + w - s / 2, 0, Math.PI / 2, s); R(x + s * 0.8, y + s * 0.8, w - s * 1.6, h - s * 1.6, 4); break; }
      case "bett": { R(x, y, w, h, 6); const pw = (w - 10 * (v + 1)) / v; for (let i = 0; i < v; i++) R(x + 10 + i * (pw + 10), y + 10, pw, h * 0.18, 8); L(x, y + h * 0.33, x + w, y + h * 0.33); L(x + w, y + h * 0.33, x + w * 0.6, y + h * 0.47, x + w * 0.6, y + h * 0.33); break; }
      case "etage": R(x, y, w, h, 4); R(x + 8, y + 10, w - 16, h * 0.17, 8); L(x, y + h * 0.33, x + w, y + h * 0.33); for (let i = 0; i < 5; i++) L(x + w - 28, y + h * 0.5 + i * h * 0.08, x + w, y + h * 0.5 + i * h * 0.08); L(x + w - 28, y + h * 0.45, x + w - 28, y + h * 0.87); break;
      case "schrank": R(x, y, w, h); L(x + 4, 0, x + w - 4, 0); for (let i = 12; i < w - 8; i += 14) L(x + i - 3, y + h * 0.18, x + i + 3, y + h * 0.82); break;
      case "laden": R(x, y, w, h); L(x, y + h - 6, x + w, y + h - 6); L(x + w / 2 - 8, y + h - 3, x + w / 2 + 8, y + h - 3); break;
      case "nacht": R(x, y, w, h); E(0, 0, Math.min(w, h) * 0.28); E(0, 0, Math.min(w, h) * 0.1); break;
      case "tv": R(x, y, w, h); R(x + w * 0.12, -3, w * 0.76, 5); R(-w * 0.12, 2, w * 0.24, h * 0.18); break;
      case "regal": R(x, y, w, h); L(x, y, x + w / 2, y + h); L(x + w / 2, y, x + w, y + h); L(x + w / 2, y, x + w / 2, y + h); break;
      case "zeile": { R(x, y, w, h); const s = w / 4; basin(x + 10, y + h * 0.2, s - 14, h * 0.6); burners(x + s * 2, y + 5, s, h - 10); L(x + w - s, y, x + w - s, y + h); break; }
      case "spuele": R(x, y, w, h); basin(x + 8, y + h * 0.2, w * 0.5, h * 0.62); for (let i = 0; i < 4; i++) L(x + w * 0.65 + i * w * 0.08, y + h * 0.25, x + w * 0.65 + i * w * 0.08, y + h * 0.75); break;
      case "kuehl": R(x, y, w, h); L(x, y + h - 7, x + w, y + h - 7); L(x, y, x + w, y + h - 7); L(x + w, y, x, y + h - 7); break;
      case "herd": R(x, y, w, h); burners(x, y, w, h); break;
      case "gs": R(x, y, w, h); L(x, y + h - 8, x + w, y + h - 8); E(0, -3, w * 0.28); L(-w * 0.28, -3, w * 0.28, -3); break;
      case "haube": ctx.setLineDash([6, 4]); R(x, y, w, h); L(x, y + h, -8, y + h * 0.4, 8, y + h * 0.4, x + w, y + h); ctx.setLineDash([]); break;
      case "insel": { R(x, y, w, h * 0.65, 3); burners(-30, y + 5, 60, h * 0.65 - 10); for (const i of [-0.22, 0.22]) E(w * i, y + h * 0.83, Math.min(18, h * 0.16)); break; }
      case "wc": R(x, y, w, h * 0.26, 4); E(0, y + h * 0.63, w * 0.45, h * 0.37); E(0, y + h * 0.65, w * 0.3, h * 0.27); break;
      case "wb": R(x, y, w, h, 4); E(0, h * 0.06, w * 0.32, h * 0.33); E(0, h * 0.06, 3); L(0, y + 3, 0, y + h * 0.3); break;
      case "dusche": R(x, y, w, h); R(x + 5, y + 5, w - 10, h - 10, 6); E(0, 0, 5); L(x + 5, y + 5, 0, 0, x + w - 5, y + 5); L(x + 5, y + h - 5, 0, 0, x + w - 5, y + h - 5); break;
      case "wanne": R(x, y, w, h); R(x + 7, y + 7, w - 14, h - 14, h * 0.4); E(x + w - 28, 0, 4); L(x + w - 4, 0, x + w - 16, 0); break;
      case "eckwanne": ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h * 0.4); ctx.quadraticCurveTo(x + w, y + h, x + w * 0.4, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill(); ctx.stroke(); E(-w * 0.05, -h * 0.05, w * 0.34, h * 0.34); E(-w * 0.05, -h * 0.05, 4); break;
      case "flach": R(x, y, w, h); break;
      case "wm": R(x, y, w, h, 3); L(x, y + h * 0.18, x + w, y + h * 0.18); E(0, h * 0.1, Math.min(w, h) * 0.32); E(0, h * 0.1, Math.min(w, h) * 0.2); break;
      case "pflanze": for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate(i * Math.PI / 4); E(0, -h * 0.28, w * 0.11, h * 0.22); ctx.restore(); } E(0, 0, w * 0.16, h * 0.16); break;
      case "staender": E(0, 0, w * 0.18, h * 0.18); for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2 + Math.PI / 4); L(0, 0, 0, -w * 0.5); E(0, -w * 0.45, 3); ctx.restore(); } break;
      case "lampe": E(0, 0, w / 2, h / 2); L(x, 0, x + w, 0); L(0, y, 0, y + h); break;
      case "buero": R(x, y, w, h * 0.55); R(-22, y + 8, 44, 8); R(-22, y + 25, 44, 14); chair(0, y + h - 30, Math.PI, 55); break;
      case "pult": R(x, y, w, h); R(-18, y + 10, 36, 26); L(-18, y + 18, 18, y + 18); break;
      case "stuhl": E(0, 0, w / 2, h / 2); chair(0, 0, 0, w * 0.75); break;
      case "tresor": R(x, y, w, h, 3); R(x + 5, y + 5, w - 10, h - 10); E(0, 0, w * 0.18); L(0, 0, w * 0.18, 0); break;
      case "teppich": ctx.save(); ctx.fillStyle = "rgba(148,163,184,0.18)"; R(x, y, w, h); ctx.setLineDash([8, 5]); ctx.fillStyle = "transparent"; R(x + 10, y + 10, w - 20, h - 20); ctx.restore(); break;
      case "heizung": R(x, y, w, h); for (let i = 8; i < w; i += 8) L(x + i, y, x + i, y + h); break;
      case "treppe": R(x, y, w, h); for (let i = 28; i < h; i += 28) L(x, y + i, x + w, y + i); L(0, y + h - 10, 0, y + 15); L(-12, y + 32, 0, y + 15, 12, y + 32); break;
      case "kamin": R(x, y, w, h); R(x + w * 0.18, y + h * 0.3, w * 0.64, h * 0.7); L(-12, h * 0.4, 0, 0, 12, h * 0.4); break;
      case "schacht": R(x, y, w, h); L(x, y, x + w, y + h); L(x + w, y, x, y + h); break;
      default: R(x, y, w, h);
    }
  }

  // Möbel aus v023 bis v029 haben noch keine Nummer
  const ALT = { "Küchenzeile": 20, "Couchtisch": 6, "Esstisch": 10, "Stuhl": 53, "Sofa": 0, "Waschbecken": 30 };
  const typ = m => m.t ?? ALT[m.name] ?? Object.keys(K).find(k => K[k][0] === m.name);

  function draw(ctx, scale) {
    if (window.__ansicht?.moebel === false) return;
    for (const m of M.list()) {
      const def = K[typ(m)] || [m.name, 0, 0, "flach"];
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.rot * Math.PI / 180);
      ctx.fillStyle = def[3] === "teppich" ? "transparent" : "rgba(255,255,255,0.88)";
      ctx.strokeStyle = m === sel ? "#ea580c" : "#334155"; ctx.lineWidth = (m === sel ? 2.4 : 1.2) / scale; ctx.lineJoin = "round";
      symbol(ctx, def[3], def[4], m.w, m.h);
      ctx.restore();
    }
  }

  const world = e => { const r = canvas.getBoundingClientRect(); return M.toWorld(e.clientX - r.left, e.clientY - r.top); };
  function hit(p) {
    return [...M.list()].reverse().find(m => {
      const a = -m.rot * Math.PI / 180, dx = p.x - m.x, dy = p.y - m.y;
      return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= m.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= Math.max(m.h / 2, 15);
    });
  }

  // Ziehen: vor der App abfangen, damit nicht gleichzeitig der Plan verschoben wird
  const stop = e => { e.stopImmediatePropagation(); e.preventDefault(); };
  document.addEventListener("pointerdown", e => {
    if (e.target !== canvas || drag || !M.selecting()) return;
    $("mbPick").classList.add("hidden");
    // fest oder ausgeblendet: Finger verschiebt nur den Plan
    if (window.__ansicht?.fest || window.__ansicht?.moebel === false) return;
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

  const size = (key, el) => { const v = Number(el.value); if (sel && v >= 5 && v <= 1000) { sel[key] = v; M.save(); M.render(); } };
  $("mbW").oninput = e => size("w", e.target);
  $("mbH").oninput = e => size("h", e.target);
  $("mbRot").onclick = () => { if (sel) { sel.rot = (sel.rot + 45) % 360; M.save(); M.render(); } };
  $("mbDel").onclick = () => { const l = M.list(), i = l.indexOf(sel); if (i >= 0) l.splice(i, 1); M.save(); select(null); };
  $("mbOk").onclick = () => select(null);
  document.querySelectorAll("[data-tool], [data-floor], [data-add-floor], .floor-bar, #btnSumme, #btnVerlegung, #btnUndo, #btnClear").forEach(el => el.addEventListener("click", () => { select(null); $("mbPick").classList.add("hidden"); }));

  window.__moebel = { draw, extend, open: () => open(null), abwaehlen: () => select(null), alle: Object.keys(K).map(Number) };
  M.render();
})();
