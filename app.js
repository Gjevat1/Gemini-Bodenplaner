/**
 * Aufmaß & Grundriss Planer
 * Version: v033-Gemini
 * Erstellt mit Gemini
 * Fixes: Syntaxfehler in segmentIntersectWithTol & findAllClosedRooms behoben,
 *        dynamische Geschosse (UG, EG, 1. OG, 2. OG ...) + sicheres ID-Löschen.
 */
(() => {
  const APP_VERSION = "v033-Gemini";
  const SNAP_STEP = 10;
  const GRID_MAJOR = 100;
  const GRID_MINOR = 50;
  const STORAGE_KEY = "aufmass_planer_projects_v014";
  const AUTOSAVE_KEY = "aufmass_planer_autosave_v014";

  const WALL_TYPES = [
    { id: "wall", label: "Massivwand / Außenwand", thickCm: 25, dash: false, isPartition: false },
    { id: "partition", label: "Trennwand (Ständer / Leichtbau)", thickCm: 12, dash: true, isPartition: true }
  ];

  const DOOR_TYPES = [
    { id: "door-in", label: "Innentür (1-flügelig)", defaultWidth: 90, kind: "single", isExterior: false, defaultDeduct: true },
    { id: "door-out", label: "Außentür / Haustür", defaultWidth: 100, kind: "single", isExterior: true, defaultDeduct: true },
    { id: "door-double", label: "Doppeltür (2-flügelig)", defaultWidth: 160, kind: "double", isExterior: false, defaultDeduct: true },
    { id: "door-sliding", label: "Schiebetür", defaultWidth: 100, kind: "sliding", isExterior: false, defaultDeduct: true },
    { id: "door-passage", label: "Türdurchgang / offene Zarge", defaultWidth: 90, kind: "passage", isExterior: false, defaultDeduct: true },
    { id: "door-balcony", label: "Terrassen- / Balkontür", defaultWidth: 90, kind: "balcony", isExterior: true, defaultDeduct: false }
  ];

  const WINDOW_TYPES = [
    { id: "win-standard", label: "Standardfenster", defaultWidth: 120, kind: "standard", defaultDeduct: false },
    { id: "win-double", label: "Doppelfenster / 2-flügelig", defaultWidth: 160, kind: "double", defaultDeduct: false },
    { id: "win-floor", label: "Bodentiefes Fenster / Festverglasung", defaultWidth: 140, kind: "floor", defaultDeduct: false },
    { id: "win-sill", label: "Fensterbank / Brüstung", defaultWidth: 120, kind: "sill", defaultDeduct: false },
    { id: "win-balcony", label: "Balkontür / Fenstertür", defaultWidth: 90, kind: "balcony", defaultDeduct: false },
    { id: "win-wide", label: "Breites Fenster / Terrassenfront", defaultWidth: 220, kind: "wide", defaultDeduct: false }
  ];

  const canvas = document.getElementById("planCanvas");
  const ctx = canvas.getContext("2d");
  const wrapper = document.getElementById("canvasWrapper");

  let state = {
    id: "proj_" + Date.now(),
    version: APP_VERSION,
    name: "Baustelle / Raum 1",
    defaultWallThickness: 25,
    defaultWallType: "wall",
    defaultDoorType: "door-in",
    defaultWindowType: "win-standard",
    walls: [],
    openings: [],
    bvh: { code: "BVH-2026-01", client: "Trendfloor Baustelle" },
    notes: [],
    roomMeta: {},
    pattern: "none",
    floors: null
  };

  let undoStack = [];
  let view = { offsetX: 0, offsetY: 0, scale: 0.85 };
  let currentTool = "select";
  let snapEnabled = true;
  let showAllDimensions = true;
  let showFloorUnderlay = true;
  let isDrawing = false;
  let drawStart = null;
  let drawCurrent = null;
  let selectedItem = null;
  let draggingOpening = null;
  let draggingNote = null;
  let draggingRoomLabel = null;
  let pointerDownPos = null;
  let pointerMoved = false;
  let modalMode = null;
  let activePointers = new Map();
  let lastPinchDist = null;
  let lastPanCenter = null;

  let activeFloorId = "eg";
  let floorViews = { eg: { offsetX: null, offsetY: null, scale: 0.85 } };

  function makeEmptyFloorData(label, level = 0) {
    return { label, level, walls: [], openings: [], notes: [], roomMeta: {}, pattern: "none" };
  }

  function getSortedFloorEntries() {
    ensureFloorsInState();
    return Object.entries(state.floors).sort((a, b) => (a[1].level ?? 0) - (b[1].level ?? 0));
  }

  function ensureFloorsInState() {
    if (!state.floors || typeof state.floors !== "object") {
      state.floors = {
        eg: {
          label: "EG",
          level: 0,
          walls: Array.isArray(state.walls) ? state.walls : [],
          openings: Array.isArray(state.openings) ? state.openings : [],
          notes: Array.isArray(state.notes) ? state.notes : [],
          roomMeta: state.roomMeta && typeof state.roomMeta === "object" ? state.roomMeta : {},
          pattern: state.pattern || "none"
        }
      };
    } else if (!state.floors.eg) {
      state.floors.eg = makeEmptyFloorData("EG", 0);
    }
    if (!state.floors[activeFloorId]) activeFloorId = "eg";
  }

  function syncActiveFloorToState() {
    const fl = state.floors[activeFloorId];
    state.walls = fl.walls;
    state.openings = fl.openings;
    state.notes = fl.notes;
    state.roomMeta = fl.roomMeta;
    state.pattern = fl.pattern;
  }

  function syncStateToActiveFloor() {
    ensureFloorsInState();
    const fl = state.floors[activeFloorId];
    fl.walls = state.walls;
    fl.openings = state.openings;
    fl.notes = state.notes;
    fl.roomMeta = state.roomMeta;
    fl.pattern = state.pattern;
  }

  function addDynamicFloor(direction) {
    syncStateToActiveFloor();
    const entries = getSortedFloorEntries();
    const levels = entries.map(([, f]) => f.level ?? 0);
    let id, label, level;
    if (direction === "ug") {
      const minLvl = Math.min(...levels);
      level = minLvl >= 0 ? -1 : minLvl - 1;
      const n = Math.abs(level);
      id = n === 1 ? "ug" : `ug${n}`;
      label = n === 1 ? "UG" : `${n}. UG`;
    } else {
      const maxLvl = Math.max(...levels);
      level = maxLvl < 0 ? 1 : maxLvl + 1;
      id = `og${level}`;
      label = `${level}. OG`;
    }
    if (!state.floors[id]) state.floors[id] = makeEmptyFloorData(label, level);
    switchFloor(id);
    renderFloorTabsDynamic();
  }

  function renderFloorTabsDynamic() {
    const container = document.getElementById("floorTabs");
    if (!container) return;
    container.innerHTML = "";
    for (const [id, fl] of getSortedFloorEntries()) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "floor-tab" + (id === activeFloorId ? " active" : "");
      btn.dataset.floor = id;
      btn.textContent = fl.label || id.toUpperCase();
      btn.addEventListener("click", () => switchFloor(id));
      container.appendChild(btn);
    }
  }

  function switchFloor(targetFloorId) {
    if (!targetFloorId || targetFloorId === activeFloorId) return;
    syncStateToActiveFloor();
    floorViews[activeFloorId] = { offsetX: view.offsetX, offsetY: view.offsetY, scale: view.scale };
    activeFloorId = targetFloorId;
    ensureFloorsInState();
    syncActiveFloorToState();
    clearSelection();
    undoStack = [];
    const savedView = floorViews[activeFloorId];
    if (savedView && savedView.offsetX !== null && savedView.offsetY !== null) {
      view.offsetX = savedView.offsetX;
      view.offsetY = savedView.offsetY;
      view.scale = savedView.scale || 0.85;
    } else {
      centerView();
    }
    renderFloorTabsDynamic();
    updateMetrics();
    render();
    saveAutosave();
  }

  function getOtherFloorData() {
    const entries = getSortedFloorEntries();
    const idx = entries.findIndex(([id]) => id === activeFloorId);
    if (idx === -1 || entries.length < 2) return null;
    const neighbor = entries[idx + 1] || entries[idx - 1];
    return neighbor ? neighbor[1] : null;
  }

  // Belagarten und Zugriff für verlegung.js / boden.js
  const BELAEGE = {
    parkett: { label: "Parkett", rgb: "217,119,6", muster: "plank-0" },
    laminat: { label: "Laminat", rgb: "202,138,4", muster: "plank-0" },
    vinyl: { label: "Vinylboden", rgb: "22,163,74", muster: "plank-0" },
    fliesen: { label: "Fliesen", rgb: "14,165,233", muster: "grid" },
    teppich: { label: "Teppich", rgb: "139,92,246", muster: "none" }
  };
  let selectedRoomKey = null;
  const roomKey = r => activeFloorId + ":" + r.poly.map(p => p.k).sort().join("|");
  function roomInfo(r) {
    const m = ensureRoomMeta(r), f = activeFloorId;
    return { poly: r.poly, areaM2: r.areaM2, name: m.name || r.name, sockelCm: getRoomSkirtingCm(r), key: roomKey(r), floor: state.floors[f].label,
      belag: (m.belag && BELAEGE[m.belag[f]] && m.belag[f]) || "", mitSockel: !(m.ohneSockel && m.ohneSockel[f]), richtung: (m.richtung && m.richtung[f]) || 0 };
  }
  window.__planer = {
    belaege: BELAEGE,
    floor: () => state.floors[activeFloorId].label,
    rooms: () => findAllClosedRooms().map(roomInfo),
    allRooms() {
      syncStateToActiveFloor();
      const keep = activeFloorId, walls = state.walls, openings = state.openings, namen = state.roomMeta, out = [];
      for (const [id, fl] of Object.entries(state.floors)) {
        activeFloorId = id; state.walls = fl.walls || []; state.openings = fl.openings || []; state.roomMeta = fl.roomMeta || (fl.roomMeta = {});
        out.push(...findAllClosedRooms().map(roomInfo));
      }
      activeFloorId = keep; state.walls = walls; state.openings = openings; state.roomMeta = namen;
      return out;
    },
    select(key) { selectedRoomKey = key; if (key) this.lastKey = key; render(); },
    set(key, field, value) {
      const r = findAllClosedRooms().find(x => roomKey(x) === key);
      if (!r) return;
      const m = ensureRoomMeta(r);
      if (field === "name") m.name = value || `Raum ${r.index}`;
      if (field === "belag") (m.belag || (m.belag = {}))[activeFloorId] = value;
      if (field === "sockel") (m.ohneSockel || (m.ohneSockel = {}))[activeFloorId] = !value;
      if (field === "richtung") (m.richtung || (m.richtung = {}))[activeFloorId] = Number(value);
      render(); saveAutosave();
    },
    tap(sx, sy) {
      if (currentTool !== "select") return null;
      const p = screenToWorld(sx, sy);
      if (findElementAt(p.x, p.y)) return { element: true };
      const r = findAllClosedRooms().find(x => isPointInPolygon(p.x, p.y, x.poly));
      return { room: r ? roomInfo(r) : null };
    }
  };

  // Zugriff für moebel.js
  window.__moebelApi = {
    list() { const all = state.moebel || (state.moebel = {}); return all[activeFloorId] || (all[activeFloorId] = []); },
    save: () => saveAutosave(),
    render: () => render(),
    toWorld: (x, y) => screenToWorld(x, y),
    selecting: () => currentTool === "select",
    unselectRoom: () => { selectedRoomKey = null; }
  };

  // Zugriff für trennlinie.js
  window.__trennApi = {
    linien() { const all = state.trennung || (state.trennung = {}); return all[activeFloorId] || (all[activeFloorId] = []); },
    walls: () => state.walls,
    toWorld: (x, y) => screenToWorld(x, y),
    scale: () => view.scale,
    render: () => render(),
    changed() { updateMetrics(); render(); saveAutosave(); }
  };

  function init() {
    loadAutosaveIfExists();
    ensureFloorsInState();
    syncActiveFloorToState();
    resizeCanvas();
    centerView();
    bindUI();
    renderFloorTabsDynamic();
    updateHeaderInfo();
    render();
    updateMetrics();
  }

  function loadAutosaveIfExists() {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY) || localStorage.getItem("aufmass_planer_autosave_v012") || localStorage.getItem("aufmass_planer_autosave_v011");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (Array.isArray(parsed.walls) || parsed.floors)) {
          state = Object.assign(state, parsed, { version: APP_VERSION });
          const pn = document.getElementById("projectName");
          if (pn) pn.value = state.name || "Baustelle / Raum 1";
        }
      }
    } catch {}
  }

  function saveAutosave() {
    try {
      syncStateToActiveFloor();
      state.version = APP_VERSION;
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(state));
    } catch {}
  }

  function resizeCanvas() {
    const rect = wrapper.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render();
  }

  function centerView() {
    const rect = wrapper.getBoundingClientRect();
    view.offsetX = rect.width / 2;
    view.offsetY = rect.height / 2;
    view.scale = 0.85;
  }

  function updateHeaderInfo() {
    document.getElementById("headerWallThick").textContent = `${state.defaultWallThickness} cm`;
  }

  window.addEventListener("resize", resizeCanvas);

  function screenToWorld(sx, sy) {
    return { x: (sx - view.offsetX) / view.scale, y: (sy - view.offsetY) / view.scale };
  }

  function snapPoint(pt) {
    const r = 22 / view.scale;
    for (const w of state.walls) {
      if (Math.hypot(pt.x - w.x1, pt.y - w.y1) < r) return { x: w.x1, y: w.y1 };
      if (Math.hypot(pt.x - w.x2, pt.y - w.y2) < r) return { x: w.x2, y: w.y2 };
    }
    if (showFloorUnderlay) {
      const other = getOtherFloorData();
      if (other && Array.isArray(other.walls)) {
        for (const w of other.walls) {
          if (Math.hypot(pt.x - w.x1, pt.y - w.y1) < r) return { x: w.x1, y: w.y1 };
          if (Math.hypot(pt.x - w.x2, pt.y - w.y2) < r) return { x: w.x2, y: w.y2 };
        }
      }
    }
    if (!snapEnabled) return { x: Math.round(pt.x), y: Math.round(pt.y) };
    return { x: Math.round(pt.x / SNAP_STEP) * SNAP_STEP, y: Math.round(pt.y / SNAP_STEP) * SNAP_STEP };
  }

  function pushUndo() {
    syncStateToActiveFloor();
    undoStack.push(JSON.stringify({
      activeFloorId,
      floors: state.floors,
      bvh: state.bvh,
      defaultWallThickness: state.defaultWallThickness,
      defaultWallType: state.defaultWallType,
      defaultDoorType: state.defaultDoorType,
      defaultWindowType: state.defaultWindowType
    }));
    if (undoStack.length > 35) undoStack.shift();
    saveAutosave();
  }

  function undo() {
    if (!undoStack.length) return;
    const prev = JSON.parse(undoStack.pop());
    if (prev.floors) {
      state.floors = prev.floors;
      if (prev.activeFloorId && state.floors[prev.activeFloorId]) activeFloorId = prev.activeFloorId;
      syncActiveFloorToState();
      renderFloorTabsDynamic();
    }
    state.bvh = prev.bvh || state.bvh;
    state.defaultWallThickness = prev.defaultWallThickness || 25;
    state.defaultWallType = prev.defaultWallType || "wall";
    state.defaultDoorType = prev.defaultDoorType || "door-in";
    state.defaultWindowType = prev.defaultWindowType || "win-standard";
    updateHeaderInfo();
    clearSelection();
    updateMetrics();
    render();
    saveAutosave();
  }

  function getWallTypeMeta(w) {
    const id = w.wallType || (getWallThickness(w) <= 15 ? "partition" : "wall");
    return WALL_TYPES.find(t => t.id === id) || WALL_TYPES[0];
  }
  function getOpeningMeta(op) {
    return (op.type === "door" ? DOOR_TYPES : WINDOW_TYPES).find(t => t.id === op.subType) || (op.type === "door" ? DOOR_TYPES[0] : WINDOW_TYPES[0]);
  }
  function wallLengthCm(w) { return Math.hypot(w.x2 - w.x1, w.y2 - w.y1); }
  function getWallThickness(w) { return w.thicknessCm || state.defaultWallThickness || 25; }
  function formatMeters(cm) { return (cm / 100).toFixed(2).replace(".", ","); }

  function projectPointOnSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return { t: 0, x: x1, y: y1, dist: Math.hypot(px - x1, py - y1) };
    let t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    const projX = x1 + t * dx, projY = y1 + t * dy;
    return { t, x: projX, y: projY, dist: Math.hypot(px - projX, py - projY) };
  }

  // --- Saubere Raumerkennung (v014-Gemini): Syntaxfehler behoben ---
  function segmentIntersectWithTol(a1, a2, b1, b2, tol) {
    const r = { x: a2.x - a1.x, y: a2.y - a1.y };
    const s = { x: b2.x - b1.x, y: b2.y - b1.y };
    const denom = r.x * s.y - r.y * s.x;
    if (Math.abs(denom) < 1e-6) return null;
    const qp = { x: b1.x - a1.x, y: b1.y - a1.y };
    const t = (qp.x * s.y - qp.y * s.x) / denom;
    const u = (qp.x * r.y - qp.y * r.x) / denom;
    const padA = tol / Math.max(1, Math.hypot(r.x, r.y));
    const padB = tol / Math.max(1, Math.hypot(s.x, s.y));
    if (t >= -padA && t <= 1 + padA && u >= -padB && u <= 1 + padB) {
      const tc = Math.max(0, Math.min(1, t));
      return { x: Math.round(a1.x + tc * r.x), y: Math.round(a1.y + tc * r.y), t: tc, u: Math.max(0, Math.min(1, u)) };
    }
    return null;
  }

  function trennSegmente() {
    const linien = (state.trennung && state.trennung[activeFloorId]) || [];
    return linien.flatMap((pts, i) => pts.slice(1).map((p, k) => ({ id: `t${i}_${k}`, x1: pts[k].x, y1: pts[k].y, x2: p.x, y2: p.y })));
  }

  // Punkt, der sicher innerhalb liegt (auch bei L-förmigen Bereichen)
  function innenPunkt(poly) {
    const ys = [...new Set(poly.map(p => p.y))].sort((a, b) => a - b);
    const y = ys.length > 1 ? (ys[0] + ys[1]) / 2 : ys[0];
    const xs = [];
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if ((a.y > y) !== (b.y > y)) xs.push(a.x + (y - a.y) / (b.y - a.y) * (b.x - a.x)); });
    xs.sort((a, b) => a - b);
    return { x: (xs[0] + xs[1]) / 2, y };
  }

  function buildPlanarSegments() {
    const eps = 12;
    // Trennlinien teilen Räume wie Wände, werden aber nicht als Wand gezeichnet
    const alle = state.walls.concat(trennSegmente());
    const rawPtsByWall = alle.map(w => [{ x: w.x1, y: w.y1, t: 0 }, { x: w.x2, y: w.y2, t: 1 }]);
    for (let i = 0; i < alle.length; i++) {
      const wA = alle[i];
      const a1 = { x: wA.x1, y: wA.y1 }, a2 = { x: wA.x2, y: wA.y2 };
      for (let j = 0; j < alle.length; j++) {
        if (i === j) continue;
        const wB = alle[j];
        for (const pt of [a1, a2]) {
          const proj = projectPointOnSegment(pt.x, pt.y, wB.x1, wB.y1, wB.x2, wB.y2);
          if (proj.dist <= eps) {
            let sx = proj.x, sy = proj.y, st = proj.t;
            if (proj.t <= 0.05) { sx = wB.x1; sy = wB.y1; st = 0; }
            else if (proj.t >= 0.95) { sx = wB.x2; sy = wB.y2; st = 1; }
            rawPtsByWall[j].push({ x: Math.round(sx), y: Math.round(sy), t: st });
          }
        }
        if (i < j) {
          const inter = segmentIntersectWithTol(a1, a2, { x: wB.x1, y: wB.y1 }, { x: wB.x2, y: wB.y2 }, eps);
          if (inter) {
            rawPtsByWall[i].push({ x: inter.x, y: inter.y, t: inter.t });
            rawPtsByWall[j].push({ x: inter.x, y: inter.y, t: inter.u });
          }
        }
      }
    }
    const clusters = [];
    for (const arr of rawPtsByWall) {
      for (const p of arr) {
        let found = clusters.find(c => Math.hypot(p.x - c.cx, p.y - c.cy) <= eps);
        if (!found) clusters.push({ cx: p.x, cy: p.y, sumX: p.x, sumY: p.y, count: 1, key: `${p.x},${p.y}` });
        else { found.sumX += p.x; found.sumY += p.y; found.count++; found.cx = Math.round(found.sumX / found.count); found.cy = Math.round(found.sumY / found.count); found.key = `${found.cx},${found.cy}`; }
      }
    }
    const canonicalNode = (x, y) => {
      let best = null, bestD = Infinity;
      for (const c of clusters) { const d = Math.hypot(x - c.cx, y - c.cy); if (d < bestD) { bestD = d; best = c; } }
      if (best && bestD <= eps * 1.5) return { x: best.cx, y: best.cy, k: best.key };
      const rx = Math.round(x), ry = Math.round(y);
      return { x: rx, y: ry, k: `${rx},${ry}` };
    };
    const segments = [];
    for (let i = 0; i < alle.length; i++) {
      const mapped = rawPtsByWall[i].map(p => ({ ...canonicalNode(p.x, p.y), t: p.t })).sort((a, b) => a.t - b.t);
      const deduped = [];
      for (const pt of mapped) if (!deduped.length || deduped[deduped.length - 1].k !== pt.k) deduped.push(pt);
      for (let k = 0; k < deduped.length - 1; k++) {
        const pA = deduped[k], pB = deduped[k + 1];
        if (pA.k !== pB.k && Math.hypot(pB.x - pA.x, pB.y - pA.y) >= 10) {
          segments.push({ id: `${alle[i].id}_s${k}`, x1: pA.x, y1: pA.y, k1: pA.k, x2: pB.x, y2: pB.y, k2: pB.k });
        }
      }
    }
    return segments;
  }

  function findAllClosedRooms() {
    const rooms = rohRaeume();
    pflegeNamen(rooms);
    return rooms;
  }

  // Namen und Belag bleiben beim Zimmer, auch wenn sich Wände ändern
  function pflegeNamen(rooms) {
    const meta = state.roomMeta || (state.roomMeta = {});
    const keyOf = r => r.poly.map(p => p.k).sort().join("|");
    const aktuell = new Set(rooms.map(keyOf));
    const auto = n => /^Raum \d+$/.test(n || "");
    const kasten = pts => ({ a: Math.min(...pts.map(p => p.x)), b: Math.min(...pts.map(p => p.y)), c: Math.max(...pts.map(p => p.x)), d: Math.max(...pts.map(p => p.y)) });
    const gleich = (u, v) => {
      const s = Math.max(0, Math.min(u.c, v.c) - Math.max(u.a, v.a)) * Math.max(0, Math.min(u.d, v.d) - Math.max(u.b, v.b));
      return s / ((u.c - u.a) * (u.d - u.b) + (v.c - v.a) * (v.d - v.b) - s || 1);
    };
    // bester früherer Eintrag an derselben Stelle
    const vorgaenger = (room, nurBenannt) => {
      const hier = kasten(room.poly);
      let best = null, wert = 0.5;
      for (const [k, m] of Object.entries(meta)) {
        if (aktuell.has(k) || (nurBenannt && auto(m.name))) continue;
        const g = gleich(hier, kasten(k.split("|").map(t => { const [x, y] = t.split(",").map(Number); return { x, y }; })));
        if (g > wert) { wert = g; best = k; }
      }
      return best;
    };
    const neu = [];
    for (const room of rooms) {
      const k = keyOf(room), m = meta[k];
      // auch früher verlorene Namen zurückholen
      if (m && !(auto(m.name) && !m.belag)) continue;
      const alt = vorgaenger(room, !!m);
      if (alt) { meta[k] = meta[alt]; delete meta[alt]; }
      else if (!m) neu.push({ k, room });
    }
    // kleinste freie Nummer unter den vorhandenen Zimmern
    const belegt = new Set();
    const offen = [];
    for (const k of aktuell) {
      const m = meta[k];
      if (!m) continue;
      if (auto(m.name) && (Number(m.name.slice(5)) > rooms.length || belegt.has(m.name))) offen.push(m);
      else belegt.add(m.name);
    }
    const frei = () => { let n = 1; while (belegt.has(`Raum ${n}`)) n++; belegt.add(`Raum ${n}`); return `Raum ${n}`; };
    for (const m of offen) m.name = frei();
    for (const { k } of neu) meta[k] = { name: frei(), fillStyle: "auto", pattern: "inherit", offsetX: 0, offsetY: 0, rotationDeg: 0, material: { category: "none", manufacturer: "Tarkett", customManufacturer: "", model: "", lengthMm: "", widthMm: "", thicknessMm: "", wastePercent: 10, layingPattern: "englisch_parallel" } };
  }

  function rohRaeume() {
    if (state.walls.length < 3) return [];
    const segments = buildPlanarSegments();
    const adj = new Map();
    for (const s of segments) {
      if (s.k1 === s.k2) continue;
      if (!adj.has(s.k1)) adj.set(s.k1, []);
      if (!adj.has(s.k2)) adj.set(s.k2, []);
      adj.get(s.k1).push({ x: s.x2, y: s.y2, k: s.k2, id: s.id });
      adj.get(s.k2).push({ x: s.x1, y: s.y1, k: s.k1, id: s.id });
    }
    // Lose Wandenden (Stummel) abschneiden, sonst wird derselbe Raum doppelt erkannt
    for (let weg = true; weg;) {
      weg = false;
      for (const [k, nbs] of adj) {
        if (new Set(nbs.map(n => n.k)).size > 1) continue;
        adj.delete(k); weg = true;
        for (const n of nbs) if (adj.has(n.k)) adj.set(n.k, adj.get(n.k).filter(m => m.k !== k));
      }
    }
    const usedHalfEdges = new Set();
    const rawCells = [];
    for (const s of segments) {
      if (!adj.has(s.k1) || !adj.has(s.k2)) continue;
      const dirs = [
        { from: { x: s.x1, y: s.y1, k: s.k1 }, to: { x: s.x2, y: s.y2, k: s.k2 } },
        { from: { x: s.x2, y: s.y2, k: s.k2 }, to: { x: s.x1, y: s.y1, k: s.k1 } }
      ];
      for (const d of dirs) {
        if (usedHalfEdges.has(`${d.from.k}->${d.to.k}`)) continue;
        const poly = [d.from], visited = [];
        let currFrom = d.from, currTo = d.to, closed = false;
        for (let step = 0; step < 120; step++) {
          visited.push(`${currFrom.k}->${currTo.k}`);
          poly.push(currTo);
          if (currTo.k === d.from.k && poly.length - 1 >= 3) { poly.pop(); closed = true; break; }
          const inAng = Math.atan2(currFrom.y - currTo.y, currFrom.x - currTo.x);
          const nbs = (adj.get(currTo.k) || []).filter(nb => nb.k !== currFrom.k);
          if (!nbs.length) break;
          let bestNb = null, bestDiff = Infinity;
          for (const nb of nbs) {
            let diff = inAng - Math.atan2(nb.y - currTo.y, nb.x - currTo.x);
            while (diff <= 0) diff += Math.PI * 2;
            if (diff < bestDiff) { bestDiff = diff; bestNb = nb; }
          }
          if (!bestNb) break;
          currFrom = currTo; currTo = { x: bestNb.x, y: bestNb.y, k: bestNb.k };
        }
        if (closed && poly.length >= 3) {
          const areaM2 = computeSignedAreaCm2(poly) / 10000;
          if (areaM2 >= 0.15) { visited.forEach(k => usedHalfEdges.add(k)); rawCells.push({ poly, areaM2 }); }
        }
      }
    }
    const seen = new Set(), uniqueCells = [];
    for (const cell of rawCells) {
      const sig = cell.poly.map(p => p.k).sort().join("|");
      if (!seen.has(sig)) { seen.add(sig); uniqueCells.push(cell); }
    }
    const filtered = uniqueCells.filter((cell, i) => !uniqueCells.some((other, j) => {
      if (i === j || other.areaM2 >= cell.areaM2 * 0.92) return false;
      const innen = innenPunkt(other.poly);
      return isPointInPolygon(innen.x, innen.y, cell.poly);
    }));
    return filtered.map((cell, idx) => ({
      index: idx + 1,
      name: `Raum ${idx + 1}`,
      poly: cell.poly,
      areaM2: cell.areaM2,
      perimCm: computePolygonPerimeterCm(cell.poly),
      cx: cell.poly.reduce((s, p) => s + p.x, 0) / cell.poly.length,
      cy: cell.poly.reduce((s, p) => s + p.y, 0) / cell.poly.length
    }));
  }

  function computeSignedAreaCm2(poly) {
    let sum = 0;
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      sum += poly[i].x * poly[j].y - poly[j].x * poly[i].y;
    }
    return sum / 2;
  }
  function computePolygonPerimeterCm(poly) {
    let sum = 0;
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      sum += Math.hypot(poly[j].x - poly[i].x, poly[j].y - poly[i].y);
    }
    return sum;
  }
  function isPointInPolygon(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi)) inside = !inside;
    }
    return inside;
  }
  function isOpeningDeducted(op) {
    if (typeof op.deductBaseboard === "boolean") return op.deductBaseboard;
    const meta = getOpeningMeta(op);
    return typeof meta.defaultDeduct === "boolean" ? meta.defaultDeduct : (op.type === "door" && op.subType !== "door-balcony");
  }
  function ensureRoomMeta(room) {
    if (!state.roomMeta) state.roomMeta = {};
    const rk = room.poly.map(p => p.k).sort().join("|");
    if (!state.roomMeta[rk]) {
      // freie Nummer wählen, damit nach dem Trennen kein Name doppelt ist
      const belegt = new Set(Object.values(state.roomMeta).map(m => m.name));
      let nr = room.index;
      while (belegt.has(`Raum ${nr}`)) nr++;
      state.roomMeta[rk] = { name: `Raum ${nr}`, fillStyle: "auto", pattern: "inherit", offsetX: 0, offsetY: 0, rotationDeg: 0, material: { category: "none", manufacturer: "Tarkett", customManufacturer: "", model: "", lengthMm: "", widthMm: "", thicknessMm: "", wastePercent: 10, layingPattern: "englisch_parallel" } };
    }
    return state.roomMeta[rk];
  }
  function getRoomSkirtingCm(room) {
    let deductCm = 0;
    for (const op of state.openings) {
      if (!isOpeningDeducted(op)) continue;
      const wall = state.walls.find(w => w.id === op.wallId);
      if (!wall) continue;
      const ox = wall.x1 + (wall.x2 - wall.x1) * op.t, oy = wall.y1 + (wall.y2 - wall.y1) * op.t;
      if (room.poly.some((p1, i) => projectPointOnSegment(ox, oy, p1.x, p1.y, room.poly[(i + 1) % room.poly.length].x, room.poly[(i + 1) % room.poly.length].y).dist <= 8)) deductCm += op.widthCm;
    }
    const linien = trennSegmente();
    if (linien.length) room.poly.forEach((p1, i) => {
      const p2 = room.poly[(i + 1) % room.poly.length];
      const auf = (x, y) => linien.some(l => projectPointOnSegment(x, y, l.x1, l.y1, l.x2, l.y2).dist <= 8);
      if (auf(p1.x, p1.y) && auf(p2.x, p2.y) && auf((p1.x + p2.x) / 2, (p1.y + p2.y) / 2)) deductCm += Math.hypot(p2.x - p1.x, p2.y - p1.y);
    });
    return Math.max(0, room.perimCm - deductCm);
  }

  function updateMetrics() {
    const rooms = findAllClosedRooms();
    document.getElementById("roomCountInfo").textContent = rooms.length === 1 ? "1 Raum" : `${rooms.length} Räume`;
    const totalPerim = state.walls.reduce((s, w) => s + wallLengthCm(w), 0);
    const doorDeduct = state.openings.reduce((s, op) => s + (isOpeningDeducted(op) ? op.widthCm : 0), 0);
    const totalArea = rooms.reduce((s, r) => s + r.areaM2, 0);
    document.getElementById("valArea").textContent = totalArea.toFixed(2).replace(".", ",") + " m²";
    document.getElementById("valPerimeter").textContent = formatMeters(totalPerim) + " lfm";
    document.getElementById("valSkirting").textContent = formatMeters(Math.max(0, totalPerim - doorDeduct)) + " lfm";
  }

  function drawFloorUnderlay() {
    if (!showFloorUnderlay) return;
    const otherFloor = getOtherFloorData();
    if (!otherFloor || !Array.isArray(otherFloor.walls) || !otherFloor.walls.length) return;
    for (const w of otherFloor.walls) {
      const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      if (len < 1) continue;
      const thick = w.thicknessCm || state.defaultWallThickness || 25, halfT = thick / 2;
      ctx.save();
      ctx.translate(w.x1, w.y1);
      ctx.rotate(Math.atan2(w.y2 - w.y1, w.x2 - w.x1));
      ctx.fillStyle = "rgba(203, 213, 225, 0.35)";
      ctx.fillRect(0, -halfT, len, thick);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = Math.max(1.1, 1.4 / view.scale);
      ctx.setLineDash([5 / view.scale, 4 / view.scale]);
      ctx.beginPath();
      ctx.moveTo(0, -halfT); ctx.lineTo(len, -halfT);
      ctx.moveTo(0, halfT); ctx.lineTo(len, halfT);
      ctx.stroke();
      ctx.restore();
    }
    const w0 = otherFloor.walls[0];
    ctx.save();
    ctx.font = `700 ${Math.max(9.5, 10.5 / view.scale)}px sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    drawCleanHaloText(`${otherFloor.label || "Nachbar"} Unterlage`, (w0.x1 + w0.x2) / 2, (w0.y1 + w0.y2) / 2, "#64748b", 3 / view.scale);
    ctx.restore();
  }

  function render() {
    const rect = wrapper.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, rect.width, rect.height);
    drawGrid(rect.width, rect.height);
    ctx.save();
    ctx.translate(view.offsetX, view.offsetY);
    ctx.scale(view.scale, view.scale);
    drawFloorUnderlay();
    const rooms = findAllClosedRooms();
    const combinedPoly = rooms.length > 0 ? rooms[0].poly : null;
    for (const room of rooms) drawSingleRoom(room);
    for (const w of state.walls) drawWallInterior(w);
    for (const w of state.walls) drawWallOutline(w, selectedItem && selectedItem.kind === "wall" && selectedItem.id === w.id);
    if (isDrawing && drawStart && drawCurrent) drawPreviewWall(drawStart, drawCurrent);
    for (const op of state.openings) {
      const wall = state.walls.find(w => w.id === op.wallId);
      if (wall) drawOpeningWithReveal(op, wall, selectedItem && selectedItem.kind === "opening" && selectedItem.id === op.id);
    }
    for (const w of state.walls) {
      const isSel = selectedItem && selectedItem.kind === "wall" && selectedItem.id === w.id;
      if (showAllDimensions || isSel) drawFineWallDimension(w, isSel, combinedPoly);
    }
    for (const note of state.notes) drawNote(note, selectedItem && selectedItem.kind === "note" && selectedItem.id === note.id);
    if (window.__moebel) window.__moebel.draw(ctx, view.scale);
    if (window.__trenn) window.__trenn.draw(ctx, view.scale);
    ctx.restore();
  }

  function drawGrid(width, height) {
    const tl = screenToWorld(0, 0), br = screenToWorld(width, height);
    ctx.lineWidth = 1;
    for (let x = Math.floor(tl.x / GRID_MINOR) * GRID_MINOR; x <= Math.ceil(br.x / GRID_MINOR) * GRID_MINOR; x += GRID_MINOR) {
      const sx = x * view.scale + view.offsetX;
      ctx.strokeStyle = x % GRID_MAJOR === 0 ? "#cbd5e1" : "#e2e8f0";
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, height); ctx.stroke();
    }
    for (let y = Math.floor(tl.y / GRID_MINOR) * GRID_MINOR; y <= Math.ceil(br.y / GRID_MINOR) * GRID_MINOR; y += GRID_MINOR) {
      const sy = y * view.scale + view.offsetY;
      ctx.strokeStyle = y % GRID_MAJOR === 0 ? "#cbd5e1" : "#e2e8f0";
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(width, sy); ctx.stroke();
    }
  }

  function drawCleanHaloText(text, x, y, color, haloWidth) {
    ctx.save();
    ctx.lineJoin = "round"; ctx.miterLimit = 2;
    ctx.strokeStyle = "rgba(248,250,252,0.94)"; ctx.lineWidth = haloWidth;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawSingleRoom(room) {
    const { poly, name, areaM2, cx, cy } = room;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
    ctx.closePath();
    const rMeta = ensureRoomMeta(room);
    const belag = BELAEGE[rMeta.belag && rMeta.belag[activeFloorId]];
    const selected = selectedRoomKey === roomKey(room);
    const effPattern = belag ? belag.muster : (rMeta.pattern && rMeta.pattern !== "inherit") ? rMeta.pattern : state.pattern;
    const fillPresets = { wood: "rgba(217,119,6,0.14)", tile: "rgba(14,165,233,0.14)", vinyl: "rgba(100,116,139,0.14)", carpet: "rgba(139,92,246,0.13)" };
    const palette = ["rgba(56,189,248,0.09)", "rgba(249,115,22,0.09)", "rgba(16,185,129,0.09)", "rgba(139,92,246,0.09)"];
    ctx.fillStyle = fillPresets[rMeta.fillStyle] || (effPattern !== "none" ? "rgba(217,119,6,0.10)" : palette[(room.index - 1) % palette.length]);
    if (belag) ctx.fillStyle = `rgba(${belag.rgb},${selected ? 0.38 : 0.18})`;
    else if (selected) ctx.fillStyle = "rgba(249,115,22,0.30)";
    ctx.fill();
    if (selected) { ctx.strokeStyle = "#f97316"; ctx.lineWidth = 4 / view.scale; ctx.stroke(); }
    const zeigen = window.__ansicht?.boden !== false;
    if (zeigen && belag && window.__verlegtZeichnen?.(ctx, roomInfo(room), view.scale)) { /* echte Verlegung gezeichnet */ }
    else if (zeigen && effPattern !== "none") {
      ctx.clip();
      const xs = poly.map(p => p.x), ys = poly.map(p => p.y);
      let minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const richtung = (rMeta.richtung && rMeta.richtung[activeFloorId]) || 0;
      if (richtung) {
        // Linien um die Raummitte drehen und den Bereich vergrößern, damit alles gefüllt bleibt
        const mx = (minX + maxX) / 2, my = (minY + maxY) / 2, h = Math.hypot(maxX - minX, maxY - minY) / 2;
        ctx.translate(mx, my); ctx.rotate(richtung * Math.PI / 180); ctx.translate(-mx, -my);
        minX = mx - h; maxX = mx + h; minY = my - h; maxY = my + h;
      }
      ctx.strokeStyle = "rgba(180,83,9,0.30)"; ctx.lineWidth = 1.1 / view.scale;
      if (belag && belag.len && effPattern !== "none") {
        // eigener Boden im echten Maß: Fliese im Raster, Dielen mit versetzten Stößen
        const linie = (a, b, c, d) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); };
        for (let y = minY, i = 0; y <= maxY; y += belag.wid, i++) {
          linie(minX, y, maxX, y);
          for (let x = minX + (effPattern === "grid" ? 0 : (i % 3) * belag.len / 3); x <= maxX; x += belag.len) linie(x, y, x, y + belag.wid);
        }
      }
      else if (effPattern === "grid") { for (let y = minY; y <= maxY; y += 40) { ctx.beginPath(); ctx.moveTo(minX, y); ctx.lineTo(maxX, y); ctx.stroke(); } for (let x = minX; x <= maxX; x += 40) { ctx.beginPath(); ctx.moveTo(x, minY); ctx.lineTo(x, maxY); ctx.stroke(); } }
      else if (effPattern === "plank-0") for (let y = minY; y <= maxY; y += 20) { ctx.beginPath(); ctx.moveTo(minX, y); ctx.lineTo(maxX, y); ctx.stroke(); }
      else if (effPattern === "plank-90") for (let x = minX; x <= maxX; x += 20) { ctx.beginPath(); ctx.moveTo(x, minY); ctx.lineTo(x, maxY); ctx.stroke(); }
      else if (effPattern === "plank-45") { const span = (maxX - minX) + (maxY - minY); for (let d = -span; d <= span; d += 25) { ctx.beginPath(); ctx.moveTo(minX + d, minY); ctx.lineTo(minX + d - (maxY - minY), maxY); ctx.stroke(); } }
      else if (effPattern === "herringbone") { const sz = 28; for (let y = minY - sz * 2; y <= maxY + sz * 2; y += sz) for (let x = minX - sz * 2; x <= maxX + sz * 2; x += sz * 2) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sz, y - sz); ctx.lineTo(x + sz * 2, y); ctx.stroke(); } }
    }
    ctx.restore();
    ctx.save();
    ctx.translate(cx + (rMeta.offsetX || 0), cy + (rMeta.offsetY || 0));
    ctx.rotate(((rMeta.rotationDeg || 0) * Math.PI) / 180);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.max(10.5, 11.5 / view.scale)}px sans-serif`;
    drawCleanHaloText((rMeta.name || name).trim(), 0, -15 / view.scale, "#475569", 3.5 / view.scale);
    ctx.font = `800 ${Math.max(11.5, 13 / view.scale)}px sans-serif`;
    if (belag) { ctx.save(); ctx.font = `600 ${Math.max(9.5, 10.5 / view.scale)}px sans-serif`; drawCleanHaloText(belag.label, 0, 28 / view.scale, "#334155", 3.5 / view.scale); ctx.restore(); }
    if (showAllDimensions) drawCleanHaloText(`${areaM2.toFixed(2).replace(".", ",")} m²`, 0, 0, "#0f172a", 3.8 / view.scale);
    ctx.font = `600 ${Math.max(9.5, 10.5 / view.scale)}px sans-serif`;
    if (showAllDimensions) drawCleanHaloText(`Sockel: ${formatMeters(getRoomSkirtingCm(room))} m¹`, 0, 14 / view.scale, "#c2410c", 3.5 / view.scale);
    ctx.restore();
  }

  function isEndpointConnected(x, y, excludeId) {
    return state.walls.some(o => o.id !== excludeId && projectPointOnSegment(x, y, o.x1, o.y1, o.x2, o.y2).dist < 3);
  }
  function drawWallInterior(w) {
    const len = wallLengthCm(w); if (len < 1) return;
    const thick = getWallThickness(w), meta = getWallTypeMeta(w);
    ctx.save(); ctx.translate(w.x1, w.y1); ctx.rotate(Math.atan2(w.y2 - w.y1, w.x2 - w.x1));
    ctx.fillStyle = meta.isPartition ? "#f1f5f9" : "#ffffff";
    ctx.fillRect(0, -thick / 2, len, thick); ctx.restore();
  }
  function drawWallOutline(w, isSelected) {
    const len = wallLengthCm(w); if (len < 1) return;
    const thick = getWallThickness(w), halfT = thick / 2, meta = getWallTypeMeta(w);
    ctx.save(); ctx.translate(w.x1, w.y1); ctx.rotate(Math.atan2(w.y2 - w.y1, w.x2 - w.x1));
    ctx.strokeStyle = isSelected ? "#f97316" : (meta.isPartition ? "#475569" : "#1e293b");
    ctx.lineWidth = isSelected ? Math.max(2, 2.2 / view.scale) : Math.max(1.3, 1.6 / view.scale);
    if (meta.isPartition && !isSelected) ctx.setLineDash([6 / view.scale, 3 / view.scale]);
    ctx.beginPath(); ctx.moveTo(0, -halfT); ctx.lineTo(len, -halfT); ctx.moveTo(0, halfT); ctx.lineTo(len, halfT); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    if (!isEndpointConnected(w.x1, w.y1, w.id)) { ctx.moveTo(0, -halfT); ctx.lineTo(0, halfT); }
    if (!isEndpointConnected(w.x2, w.y2, w.id)) { ctx.moveTo(len, -halfT); ctx.lineTo(len, halfT); }
    ctx.stroke();
    if (isSelected) { ctx.fillStyle = "#f97316"; const r = 4.5 / view.scale; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.arc(len, 0, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  function drawFineWallDimension(w, isSelected, poly) {
    const len = wallLengthCm(w); if (len <= 12) return;
    const thick = getWallThickness(w), mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2;
    let angle = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
    const nx1 = -Math.sin(angle), ny1 = Math.cos(angle);
    let side = (poly && isPointInPolygon(mx + nx1 * (thick / 2 + 15), my + ny1 * (thick / 2 + 15), poly)) ? -1 : 1;
    const dist = thick / 2 + 11 / view.scale;
    if (angle > Math.PI / 2 || angle <= -Math.PI / 2) angle += Math.PI;
    ctx.save(); ctx.translate(mx + nx1 * dist * side, my + ny1 * dist * side); ctx.rotate(angle);
    ctx.font = `${isSelected ? "700" : "600"} ${Math.max(10.5, 11.5 / view.scale)}px sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const prefix = getWallTypeMeta(w).isPartition ? "TW " : "";
    drawCleanHaloText(isSelected ? `${prefix}${formatMeters(len)} m (${thick} cm)` : `${prefix}${formatMeters(len)} m`, 0, 0, isSelected ? "#ea580c" : "#334155", 3.5 / view.scale);
    ctx.restore();
  }
  function drawPreviewWall(p1, p2) {
    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y); if (len < 2) return;
    const thick = state.defaultWallThickness || 25, halfT = thick / 2;
    let angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    ctx.save(); ctx.translate(p1.x, p1.y); ctx.rotate(angle);
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(0, -halfT, len, thick);
    ctx.strokeStyle = "#f97316"; ctx.lineWidth = Math.max(1.5, 1.8 / view.scale);
    ctx.setLineDash([7 / view.scale, 5 / view.scale]); ctx.strokeRect(0, -halfT, len, thick); ctx.restore();
    if (angle > Math.PI / 2 || angle <= -Math.PI / 2) angle += Math.PI;
    ctx.save(); ctx.translate((p1.x + p2.x) / 2, (p1.y + p2.y) / 2 - (halfT + 12 / view.scale)); ctx.rotate(angle);
    ctx.font = `700 ${Math.max(11, 12 / view.scale)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    drawCleanHaloText(`${formatMeters(len)} m · ${thick} cm`, 0, 0, "#ea580c", 4 / view.scale); ctx.restore();
  }
  function drawOpeningWithReveal(op, wall, isSelected) {
    const dx = wall.x2 - wall.x1, dy = wall.y2 - wall.y1; if (Math.hypot(dx, dy) < 10) return;
    const thick = getWallThickness(wall), halfT = thick / 2, angle = Math.atan2(dy, dx), meta = getOpeningMeta(op);
    const halfW = op.widthCm / 2, activeColor = isSelected ? "#f97316" : (meta.isExterior ? "#0369a1" : "#0284c7");
    ctx.save(); ctx.translate(wall.x1 + dx * op.t, wall.y1 + dy * op.t); ctx.rotate(angle);
    ctx.fillStyle = "#f8fafc"; ctx.fillRect(-halfW, -halfT - 2.5 / view.scale, op.widthCm, thick + 5 / view.scale);
    ctx.strokeStyle = isSelected ? "#f97316" : "#1e293b"; ctx.lineWidth = isSelected ? Math.max(2, 2.2 / view.scale) : Math.max(1.3, 1.6 / view.scale);
    ctx.beginPath(); ctx.moveTo(-halfW, -halfT); ctx.lineTo(-halfW, halfT); ctx.moveTo(halfW, -halfT); ctx.lineTo(halfW, halfT); ctx.stroke();
    if (op.type === "door") {
      const dirSide = (op.flip % 2 === 0) ? 1 : -1;
      const hingeSide = (Math.floor(op.flip / 2) % 2 === 0) ? -1 : 1;
      const hingeX = hingeSide * halfW, hingeY = dirSide * halfT;
      ctx.strokeStyle = activeColor; ctx.lineWidth = Math.max(2, 2.3 / view.scale);
      ctx.beginPath(); ctx.moveTo(hingeX, hingeY); ctx.lineTo(hingeX, hingeY + dirSide * op.widthCm); ctx.stroke();
      ctx.setLineDash([4 / view.scale, 4 / view.scale]); ctx.lineWidth = 1.2 / view.scale;
      ctx.beginPath();
      if (hingeSide < 0) ctx.arc(hingeX, hingeY, op.widthCm, dirSide > 0 ? 0 : -Math.PI / 2, dirSide > 0 ? Math.PI / 2 : 0);
      else ctx.arc(hingeX, hingeY, op.widthCm, dirSide > 0 ? Math.PI / 2 : Math.PI, dirSide > 0 ? Math.PI : 1.5 * Math.PI);
      ctx.stroke(); ctx.setLineDash([]);
    } else {
      const fh = Math.min(8, thick * 0.34);
      ctx.strokeStyle = activeColor; ctx.lineWidth = Math.max(1.5, 1.7 / view.scale);
      ctx.strokeRect(-halfW, -fh / 2, op.widthCm, fh);
    }
    ctx.restore();
  }
  function drawNote(note, isSelected) {
    ctx.save();
    const fs = Math.max(11, 12 / view.scale); ctx.font = `600 ${fs}px sans-serif`;
    const bw = ctx.measureText(note.text).width + 16 / view.scale, bh = fs + 10 / view.scale;
    ctx.fillStyle = isSelected ? "#f97316" : "rgba(254,240,138,0.92)";
    ctx.strokeStyle = "#ca8a04"; ctx.lineWidth = 1.2 / view.scale;
    ctx.fillRect(note.x - bw / 2, note.y - bh / 2, bw, bh); ctx.strokeRect(note.x - bw / 2, note.y - bh / 2, bw, bh);
    ctx.fillStyle = isSelected ? "#fff" : "#1e293b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(note.text, note.x, note.y); ctx.restore();
  }

  function findElementAt(wx, wy) {
    const baseHit = 22 / view.scale;
    for (let i = state.notes.length - 1; i >= 0; i--) {
      const n = state.notes[i]; if (Math.abs(wx - n.x) < 60 && Math.abs(wy - n.y) < 25) return { kind: "note", id: n.id };
    }
    for (let i = state.openings.length - 1; i >= 0; i--) {
      const op = state.openings[i], w = state.walls.find(x => x.id === op.wallId); if (!w) continue;
      if (Math.hypot(wx - (w.x1 + (w.x2 - w.x1) * op.t), wy - (w.y1 + (w.y2 - w.y1) * op.t)) < Math.max(baseHit, op.widthCm * 0.55, getWallThickness(w) / 2 + 8)) return { kind: "opening", id: op.id };
    }
    for (let i = state.walls.length - 1; i >= 0; i--) {
      const w = state.walls[i];
      if (projectPointOnSegment(wx, wy, w.x1, w.y1, w.x2, w.y2).dist < Math.max(baseHit, getWallThickness(w) / 2 + 8 / view.scale)) return { kind: "wall", id: w.id };
    }
    return null;
  }
  function findNearestWall(wx, wy) {
    let best = null, minDist = 45 / view.scale;
    for (const w of state.walls) {
      const p = projectPointOnSegment(wx, wy, w.x1, w.y1, w.x2, w.y2);
      if (p.dist < Math.max(minDist, getWallThickness(w) / 2 + 18 / view.scale)) { minDist = p.dist; best = { wall: w, t: p.t }; }
    }
    return best;
  }
  function selectElement(item) {
    selectedItem = item;
    const bar = document.getElementById("selectionBar"), label = document.getElementById("selectionLabel");
    if (!item) { bar.classList.add("hidden"); render(); return; }
    bar.classList.remove("hidden");
    const btnType = document.getElementById("btnTypeMenu"), btnLen = document.getElementById("btnEditLength"), btnThk = document.getElementById("btnEditThickness"), btnFlip = document.getElementById("btnFlipElement"), btnDed = document.getElementById("btnToggleDeduct");
    if (item.kind === "wall") {
      const w = state.walls.find(x => x.id === item.id);
      if (!w) { bar.classList.add("hidden"); return; }
      label.textContent = `${getWallTypeMeta(w).isPartition ? "Trennwand" : "Wand"}: ${formatMeters(wallLengthCm(w))} m · ${getWallThickness(w)} cm`;
      btnType.style.display = btnLen.style.display = btnThk.style.display = "inline-block";
      btnFlip.style.display = btnDed.style.display = "none";
      btnLen.textContent = "📏 Länge";
    } else if (item.kind === "opening") {
      const op = state.openings.find(x => x.id === item.id);
      if (!op) { bar.classList.add("hidden"); return; }
      const ded = isOpeningDeducted(op);
      label.textContent = `${getOpeningMeta(op).label} ${Math.round(op.widthCm)} cm`;
      btnType.style.display = btnLen.style.display = btnDed.style.display = "inline-block";
      btnThk.style.display = "none";
      btnFlip.style.display = op.type === "door" ? "inline-block" : "none";
      btnLen.textContent = "📏 Breite";
      btnDed.textContent = ded ? "✅ Sockel-Abzug" : "⬜ Sockel-Abzug";
    } else {
      label.textContent = "Raum-Notiz";
      btnType.style.display = btnLen.style.display = btnThk.style.display = btnFlip.style.display = btnDed.style.display = "none";
    }
    render();
  }
  function clearSelection() { selectElement(null); }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect(), sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    activePointers.set(e.pointerId, { x: sx, y: sy }); pointerDownPos = { x: sx, y: sy }; pointerMoved = false;
    if (activePointers.size === 2) {
      isDrawing = false; drawStart = null;
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      lastPanCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      return;
    }
    const worldPt = screenToWorld(sx, sy);
    if (currentTool === "wall") { isDrawing = true; drawStart = snapPoint(worldPt); drawCurrent = drawStart; clearSelection(); }
    else if (currentTool === "door" || currentTool === "window") {
      const hit = findNearestWall(worldPt.x, worldPt.y);
      if (hit) {
        pushUndo();
        const cat = currentTool === "door" ? DOOR_TYPES : WINDOW_TYPES;
        const subMeta = cat.find(c => c.id === (currentTool === "door" ? state.defaultDoorType : state.defaultWindowType)) || cat[0];
        const newOp = { id: "op_" + Date.now(), type: currentTool, subType: subMeta.id, wallId: hit.wall.id, t: Math.max(0.1, Math.min(0.9, hit.t)), widthCm: subMeta.defaultWidth, deductBaseboard: !!subMeta.defaultDeduct, flip: 0 };
        state.openings.push(newOp); selectElement({ kind: "opening", id: newOp.id }); updateMetrics(); render(); saveAutosave();
      }
    } else if (currentTool === "note") { pendingNotePos = worldPt; document.getElementById("inputNoteText").value = ""; document.getElementById("noteModal").classList.remove("hidden"); }
    else if (currentTool === "select") {
      const hit = findElementAt(worldPt.x, worldPt.y);
      selectElement(hit);
      if (hit && hit.kind === "opening") draggingOpening = state.openings.find(o => o.id === hit.id);
      else if (hit && hit.kind === "note") draggingNote = state.notes.find(n => n.id === hit.id);
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!activePointers.has(e.pointerId)) return;
    const rect = canvas.getBoundingClientRect(), sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    activePointers.set(e.pointerId, { x: sx, y: sy });
    if (pointerDownPos && Math.hypot(sx - pointerDownPos.x, sy - pointerDownPos.y) > 6) pointerMoved = true;
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      if (lastPinchDist && lastPanCenter) {
        const ns = Math.max(0.25, Math.min(3.5, view.scale * (dist / lastPinchDist)));
        view.offsetX = center.x - (center.x - view.offsetX) * (ns / view.scale) + (center.x - lastPanCenter.x);
        view.offsetY = center.y - (center.y - view.offsetY) * (ns / view.scale) + (center.y - lastPanCenter.y);
        view.scale = ns; render();
      }
      lastPinchDist = dist; lastPanCenter = center; return;
    }
    const worldPt = screenToWorld(sx, sy);
    if (isDrawing && currentTool === "wall") {
      let snapped = snapPoint(worldPt);
      const dx = snapped.x - drawStart.x, dy = snapped.y - drawStart.y;
      if (Math.abs(dx) > 20 && Math.abs(dy) < Math.abs(dx) * 0.1) snapped.y = drawStart.y;
      if (Math.abs(dy) > 20 && Math.abs(dx) < Math.abs(dy) * 0.1) snapped.x = drawStart.x;
      drawCurrent = snapped; render();
    } else if (draggingOpening && pointerMoved) {
      const wall = state.walls.find(w => w.id === draggingOpening.wallId);
      if (wall) { draggingOpening.t = Math.max(0.08, Math.min(0.92, projectPointOnSegment(worldPt.x, worldPt.y, wall.x1, wall.y1, wall.x2, wall.y2).t)); render(); }
    } else if (draggingNote && pointerMoved) { draggingNote.x = worldPt.x; draggingNote.y = worldPt.y; render(); }
  });

  function endPointer(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) { lastPinchDist = null; lastPanCenter = null; }
    if (isDrawing && drawStart && drawCurrent && Math.hypot(drawCurrent.x - drawStart.x, drawCurrent.y - drawStart.y) >= 15) {
      pushUndo();
      state.walls.push({ id: "w_" + Date.now() + "_" + Math.floor(Math.random() * 1000), x1: drawStart.x, y1: drawStart.y, x2: drawCurrent.x, y2: drawCurrent.y, thicknessCm: state.defaultWallThickness, wallType: state.defaultWallType });
      updateMetrics(); saveAutosave();
    }
    isDrawing = false; drawStart = null; drawCurrent = null; draggingOpening = null; draggingNote = null; render();
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  let pendingNotePos = null;
  function openNumberModal({ mode, title, hint, currentVal, presets }) {
    modalMode = mode;
    document.getElementById("lengthModalTitle").textContent = title;
    document.getElementById("lengthModalHint").textContent = hint;
    const input = document.getElementById("inputCm"); input.value = Math.round(currentVal);
    const pc = document.getElementById("quickPresets"); pc.innerHTML = "";
    presets.forEach(cm => { const b = document.createElement("button"); b.type = "button"; b.textContent = `${cm} cm`; b.onclick = () => input.value = cm; pc.appendChild(b); });
    document.getElementById("lengthModal").classList.remove("hidden");
  }

  function bindUI() {
    document.querySelectorAll("[data-add-floor]").forEach(btn => btn.addEventListener("click", () => addDynamicFloor(btn.dataset.addFloor)));
    const btnUnderlay = document.getElementById("btnToggleUnderlay");
    if (btnUnderlay) btnUnderlay.addEventListener("click", () => { showFloorUnderlay = !showFloorUnderlay; btnUnderlay.classList.toggle("active", showFloorUnderlay); render(); });
    document.querySelectorAll(".tool-btn").forEach(btn => btn.addEventListener("click", () => {
      if (btn.dataset.tool === "pattern") { document.getElementById("patternModal").classList.remove("hidden"); return; }
      document.querySelectorAll(".tool-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active"); currentTool = btn.dataset.tool; if (currentTool !== "select") clearSelection();
    }));
    document.getElementById("btnWallSettings").addEventListener("click", () => openNumberModal({ mode: "defaultWallThickness", title: "Standard-Wandstärke", hint: "cm:", currentVal: state.defaultWallThickness, presets: [10, 12, 15, 20, 25, 30, 38] }));
    document.getElementById("btnUndo").addEventListener("click", undo);
    document.getElementById("btnClear").addEventListener("click", () => {
      if (!state.walls.length && !state.notes.length) return;
      if (confirm("Aktuelles Geschoss wirklich leeren?")) { pushUndo(); state.walls = []; state.openings = []; state.notes = []; state.roomMeta = {}; clearSelection(); updateMetrics(); render(); saveAutosave(); }
    });
    document.getElementById("projectName").addEventListener("input", e => { state.name = e.target.value || "Unbenannt"; saveAutosave(); });
    document.getElementById("btnZoomIn").addEventListener("click", () => { view.scale = Math.min(3.5, view.scale * 1.2); render(); });
    document.getElementById("btnZoomOut").addEventListener("click", () => { view.scale = Math.max(0.25, view.scale / 1.2); render(); });
    document.getElementById("btnResetView").addEventListener("click", () => { centerView(); render(); });
    document.getElementById("btnSnap").addEventListener("click", e => { snapEnabled = !snapEnabled; e.currentTarget.classList.toggle("toggle-active", snapEnabled); });
    document.getElementById("btnToggleDims").addEventListener("click", e => { showAllDimensions = !showAllDimensions; e.currentTarget.classList.toggle("toggle-active", showAllDimensions); render(); });
    document.getElementById("btnDeleteSelected").addEventListener("click", () => {
      if (!selectedItem) return;
      pushUndo();
      if (selectedItem.kind === "wall") { state.walls = state.walls.filter(w => w.id !== selectedItem.id); state.openings = state.openings.filter(o => o.wallId !== selectedItem.id); }
      else if (selectedItem.kind === "opening") state.openings = state.openings.filter(o => o.id !== selectedItem.id);
      else if (selectedItem.kind === "note") state.notes = state.notes.filter(n => n.id !== selectedItem.id);
      clearSelection(); updateMetrics(); render(); saveAutosave();
    });
    document.getElementById("btnFlipElement").addEventListener("click", () => {
      if (!selectedItem || selectedItem.kind !== "opening") return;
      const op = state.openings.find(o => o.id === selectedItem.id); if (op) { pushUndo(); op.flip = (op.flip + 1) % 4; selectElement(selectedItem); render(); saveAutosave(); }
    });
    document.getElementById("btnToggleDeduct").addEventListener("click", () => {
      if (!selectedItem || selectedItem.kind !== "opening") return;
      const op = state.openings.find(o => o.id === selectedItem.id); if (op) { pushUndo(); op.deductBaseboard = !isOpeningDeducted(op); selectElement(selectedItem); updateMetrics(); render(); saveAutosave(); }
    });
    document.getElementById("btnEditLength").addEventListener("click", () => {
      if (!selectedItem) return;
      if (selectedItem.kind === "wall") { const w = state.walls.find(x => x.id === selectedItem.id); openNumberModal({ mode: "wallLength", title: "Wandlänge (cm)", hint: "", currentVal: wallLengthCm(w), presets: [100, 200, 300, 400, 500] }); }
      else if (selectedItem.kind === "opening") { const op = state.openings.find(x => x.id === selectedItem.id); openNumberModal({ mode: "openingWidth", title: "Breite (cm)", hint: "", currentVal: op.widthCm, presets: [80, 90, 100, 120, 160] }); }
    });
    document.getElementById("btnEditThickness").addEventListener("click", () => {
      if (!selectedItem || selectedItem.kind !== "wall") return;
      const w = state.walls.find(x => x.id === selectedItem.id); openNumberModal({ mode: "wallThickness", title: "Wandstärke (cm)", hint: "", currentVal: getWallThickness(w), presets: [10, 12, 15, 20, 25, 30] });
    });
    document.getElementById("btnCancelLength").addEventListener("click", () => document.getElementById("lengthModal").classList.add("hidden"));
    document.getElementById("btnSaveLength").addEventListener("click", () => {
      const val = parseFloat(document.getElementById("inputCm").value); if (!val || val < 5) return;
      pushUndo();
      if (modalMode === "defaultWallThickness") { state.defaultWallThickness = val; updateHeaderInfo(); }
      else if (modalMode === "wallThickness" && selectedItem?.kind === "wall") { const w = state.walls.find(x => x.id === selectedItem.id); if (w) w.thicknessCm = val; selectElement(selectedItem); }
      else if (modalMode === "wallLength" && selectedItem?.kind === "wall") { const w = state.walls.find(x => x.id === selectedItem.id); const cl = wallLengthCm(w); if (w && cl > 0) { const r = val / cl; w.x2 = Math.round(w.x1 + (w.x2 - w.x1) * r); w.y2 = Math.round(w.y1 + (w.y2 - w.y1) * r); } selectElement(selectedItem); updateMetrics(); }
      else if (modalMode === "openingWidth" && selectedItem?.kind === "opening") { const op = state.openings.find(x => x.id === selectedItem.id); if (op) op.widthCm = val; selectElement(selectedItem); updateMetrics(); }
      document.getElementById("lengthModal").classList.add("hidden"); render(); saveAutosave();
    });
    document.querySelectorAll(".pattern-opt").forEach(btn => btn.addEventListener("click", () => { pushUndo(); state.pattern = btn.dataset.pattern; document.getElementById("patternModal").classList.add("hidden"); render(); saveAutosave(); }));
    document.getElementById("btnClosePattern").addEventListener("click", () => document.getElementById("patternModal").classList.add("hidden"));
    document.getElementById("btnCancelNote").addEventListener("click", () => document.getElementById("noteModal").classList.add("hidden"));
    document.getElementById("btnSaveNote").addEventListener("click", () => {
      const text = document.getElementById("inputNoteText").value.trim();
      if (text && pendingNotePos) { pushUndo(); state.notes.push({ id: "n_" + Date.now(), x: pendingNotePos.x, y: pendingNotePos.y, text }); render(); saveAutosave(); }
      document.getElementById("noteModal").classList.add("hidden");
    });
    document.getElementById("btnCloseTypeModal").addEventListener("click", () => document.getElementById("typeModal").classList.add("hidden"));
    document.getElementById("btnCloseBvhModal").addEventListener("click", () => document.getElementById("bvhModal").classList.add("hidden"));
    document.getElementById("btnBvhSettings").addEventListener("click", () => document.getElementById("bvhModal").classList.remove("hidden"));
    document.getElementById("btnSaveBvhModal").addEventListener("click", () => { state.bvh = { code: document.getElementById("inputBvhCode").value.trim(), client: document.getElementById("inputBvhClient").value.trim() }; saveAutosave(); document.getElementById("bvhModal").classList.add("hidden"); });
    document.getElementById("btnRoomsMaterial").addEventListener("click", () => document.getElementById("roomsModal").classList.remove("hidden"));
    document.getElementById("btnCloseRoomsModal").addEventListener("click", () => document.getElementById("roomsModal").classList.add("hidden"));
    document.getElementById("btnSaveRoomDetails").addEventListener("click", () => document.getElementById("roomsModal").classList.add("hidden"));
    document.getElementById("btnProjects").addEventListener("click", () => { document.getElementById("saveProjectNameInput").value = state.name; refreshSavedList(); document.getElementById("projectsModal").classList.remove("hidden"); });
    document.getElementById("btnCloseProjects").addEventListener("click", () => document.getElementById("projectsModal").classList.add("hidden"));
    document.getElementById("btnSaveLocal").addEventListener("click", () => {
      syncStateToActiveFloor();
      const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      const copy = JSON.parse(JSON.stringify(state)); copy.updatedAt = new Date().toLocaleString("de-AT");
      const idx = list.findIndex(p => p.id === state.id); if (idx >= 0) list[idx] = copy; else list.unshift(copy);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); saveAutosave(); refreshSavedList();
    });
    document.getElementById("btnNewProject").addEventListener("click", () => {
      state = { id: "proj_" + Date.now(), version: APP_VERSION, name: "Neues Projekt", defaultWallThickness: 25, defaultWallType: "wall", defaultDoorType: "door-in", defaultWindowType: "win-standard", bvh: { code: "", client: "" }, walls: [], openings: [], notes: [], roomMeta: {}, pattern: "none", floors: { eg: makeEmptyFloorData("EG", 0) } };
      activeFloorId = "eg"; syncActiveFloorToState(); renderFloorTabsDynamic(); clearSelection(); updateMetrics(); centerView(); render(); saveAutosave();
      document.getElementById("projectsModal").classList.add("hidden");
    });
    document.getElementById("btnExportPNG").addEventListener("click", () => { const a = document.createElement("a"); a.download = `${APP_VERSION}.png`; a.href = canvas.toDataURL("image/png"); a.click(); });
    document.getElementById("btnPrintPDF").addEventListener("click", () => { document.getElementById("projectsModal").classList.add("hidden"); window.print(); });
    document.getElementById("btnExportJSON").addEventListener("click", () => {
      syncStateToActiveFloor();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
      a.download = `${state.name}_${APP_VERSION}.json`; a.click();
    });
    document.getElementById("inputImportJSON").addEventListener("change", e => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader(); r.onload = ev => { try { const d = JSON.parse(ev.target.result); if (!d.floors) state.floors = null; state.moebel = d.moebel || {}; state.trennung = d.trennung || {}; state = Object.assign(state, d, { version: APP_VERSION }); ensureFloorsInState(); syncActiveFloorToState(); undoStack = []; clearSelection(); renderFloorTabsDynamic(); updateMetrics(); render(); saveAutosave(); document.getElementById("projectsModal").classList.add("hidden"); } catch { alert("Ungültige JSON-Datei."); } }; r.readAsText(f);
    });
  }

  function refreshSavedList() {
    const c = document.getElementById("savedProjectsList"); if (!c) return;
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    c.innerHTML = list.length ? "" : `<div class="modal-hint">Noch keine gespeicherten Projekte.</div>`;
    list.forEach(p => {
      const div = document.createElement("div"); div.className = "saved-item";
      div.innerHTML = `<div class="saved-item-info"><span class="saved-item-title">${p.name}</span><span class="saved-item-meta">${p.updatedAt || ""}</span></div><div class="saved-item-actions"><button class="load-btn">Laden</button><button class="del">✕</button></div>`;
      div.querySelector(".load-btn").onclick = () => { state = JSON.parse(JSON.stringify(p)); ensureFloorsInState(); syncActiveFloorToState(); undoStack = []; clearSelection(); renderFloorTabsDynamic(); updateMetrics(); render(); document.getElementById("projectsModal").classList.add("hidden"); };
      div.querySelector(".del").onclick = () => { localStorage.setItem(STORAGE_KEY, JSON.stringify(list.filter(x => x.id !== p.id))); refreshSavedList(); };
      c.appendChild(div);
    });
  }

  init();
})();
