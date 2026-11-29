/**
 * Aufmass_Grundriss_Planer - Version: v006-Gemini
 * Fokus: Raumbeschriftung (verschieb-/drehbar), Sockelleiste m1 (Umfang - Türen mit Option),
 * Bodenbelag/Platten (1 Hauptschicht inkl. Hersteller, Maße, Verlegeart), erweiterte Türen & Fenster.
 * Vorbereitet für spätere Erweiterung: Mehrschicht-Aufbau (layers) & Möbel-Presets (furniture).
 */

const SCALE_PX_PER_M = 50; // 50 px = 1,00 m
const GRID_SNAP_PX = 10;   // 20 cm Raster

const OPENING_CATALOG = {
  drehtuer_1: { label: "Einflügelige Drehtür", kind: "door", defaultDeduct: true },
  drehtuer_2: { label: "Doppelflügelige Tür", kind: "door", defaultDeduct: true },
  schiebetuer: { label: "Schiebetür", kind: "door", defaultDeduct: true },
  durchgang: { label: "Türdurchgang / offene Zarge", kind: "door", defaultDeduct: true },
  terrassentuer: { label: "Terrassen- / Balkontür", kind: "door", defaultDeduct: true },
  fenster_std: { label: "Standardfenster", kind: "window", defaultDeduct: false },
  fenster_bodentief: { label: "Bodentiefes Fenster", kind: "window", defaultDeduct: false },
  fensterbank: { label: "Fensterbank / Brüstung", kind: "window", defaultDeduct: false }
};

const state = {
  version: "v006-Gemini",
  activeTool: "wall",
  selectedRoomId: "room_1",
  selectedOpeningId: null,
  drawingWallStart: null,
  drawingCurrentPt: null,
  draggingLabelRoomId: null,
  dragOffset: { x: 0, y: 0 },
  walls: [
    { id: "w1", x1: 60, y1: 60, x2: 310, y2: 60 },
    { id: "w2", x1: 310, y1: 60, x2: 310, y2: 260 },
    { id: "w3", x1: 310, y1: 260, x2: 60, y2: 260 },
    { id: "w4", x1: 60, y1: 260, x2: 60, y2: 60 }
  ],
  rooms: [
    {
      id: "room_1",
      name: "Wohnzimmer",
      presetType: "wohnzimmer",
      polygon: [
        { x: 60, y: 60 },
        { x: 310, y: 60 },
        { x: 310, y: 260 },
        { x: 60, y: 260 }
      ],
      label: {
        offsetX: 0,
        offsetY: 0,
        rotationDeg: 0
      },
      material: {
        category: "parkett",
        manufacturer: "Weitzer",
        customManufacturer: "",
        model: "Eiche Natur",
        lengthMm: 2200,
        widthMm: 195,
        thicknessMm: 14,
        layingPattern: "englisch_parallel",
        wastePercent: 10
      },
      future: {
        layers: [],
        furniture: []
      }
    }
  ],
  openings: [
    {
      id: "op_1",
      roomId: "room_1",
      wallId: "w3",
      type: "drehtuer_1",
      widthCm: 90,
      heightCm: 200,
      side: "links",
      swing: "innen",
      deductBaseboard: true,
      posRatio: 0.35
    },
    {
      id: "op_2",
      roomId: "room_1",
      wallId: "w1",
      type: "fenster_std",
      widthCm: 140,
      heightCm: 130,
      side: "mitte",
      swing: "innen",
      deductBaseboard: false,
      posRatio: 0.5
    }
  ]
};

const canvas = document.getElementById("planCanvas");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = rect.height;
  render();
}
window.addEventListener("resize", resizeCanvas);

function snap(val) {
  return Math.round(val / GRID_SNAP_PX) * GRID_SNAP_PX;
}

function dist(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function getPolygonCenter(poly) {
  let sx = 0, sy = 0;
  poly.forEach(p => { sx += p.x; sy += p.y; });
  return { x: sx / poly.length, y: sy / poly.length };
}

function calcPolygonMetrics(poly) {
  let areaPx2 = 0;
  let perimPx = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    areaPx2 += (p1.x * p2.y - p2.x * p1.y);
    perimPx += dist(p1, p2);
  }
  const areaM2 = Math.abs(areaPx2 / 2) / (SCALE_PX_PER_M * SCALE_PX_PER_M);
  const perimeterLfm = perimPx / SCALE_PX_PER_M;
  return { areaM2, perimeterLfm };
}

function calcRoomBaseboard(room) {
  const { areaM2, perimeterLfm } = calcPolygonMetrics(room.polygon);
  const roomOpenings = state.openings.filter(o => o.roomId === room.id && o.deductBaseboard);
  const deductionLfm = roomOpenings.reduce((sum, o) => sum + (Number(o.widthCm) || 0) / 100, 0);
  const netBaseboardLfm = Math.max(0, perimeterLfm - deductionLfm);
  return { areaM2, perimeterLfm, deductionLfm, netBaseboardLfm };
}

function getSelectedRoom() {
  return state.rooms.find(r => r.id === state.selectedRoomId) || state.rooms[0] || null;
}

function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect = ((yi > pt.y) !== (yj > pt.y)) &&
      (pt.x < (xj - xi) * (pt.y - yi) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function nearestWall(pt) {
  let best = null;
  let minD = 28;
  for (const w of state.walls) {
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) continue;
    let t = ((pt.x - w.x1) * dx + (pt.y - w.y1) * dy) / len2;
    t = Math.max(0.1, Math.min(0.9, t));
    const proj = { x: w.x1 + t * dx, y: w.y1 + t * dy };
    const d = dist(pt, proj);
    if (d < minD) {
      minD = d;
      best = { wall: w, ratio: t, point: proj };
    }
  }
  return best;
}

function tryDetectNewRoom() {
  if (state.walls.length < 3) return;
  const last = state.walls[state.walls.length - 1];
  const visited = [];
  let curr = { x: last.x2, y: last.y2 };
  const target = { x: last.x1, y: last.y1 };
  const usedIds = new Set([last.id]);
  visited.push(target, curr);

  for (let step = 0; step < 12; step++) {
    const nextWall = state.walls.find(w => !usedIds.has(w.id) && (
      (Math.abs(w.x1 - curr.x) < 4 && Math.abs(w.y1 - curr.y) < 4) ||
      (Math.abs(w.x2 - curr.x) < 4 && Math.abs(w.y2 - curr.y) < 4)
    ));
    if (!nextWall) break;
    usedIds.add(nextWall.id);
    const nextPt = (Math.abs(nextWall.x1 - curr.x) < 4 && Math.abs(nextWall.y1 - curr.y) < 4)
      ? { x: nextWall.x2, y: nextWall.y2 }
      : { x: nextWall.x1, y: nextWall.y1 };
    if (Math.abs(nextPt.x - target.x) < 4 && Math.abs(nextPt.y - target.y) < 4 && visited.length >= 3) {
      const idx = state.rooms.length + 1;
      const newRoom = {
        id: "room_" + Date.now(),
        name: "Raum " + idx,
        presetType: "standard",
        polygon: visited,
        label: { offsetX: 0, offsetY: 0, rotationDeg: 0 },
        material: {
          category: "parkett",
          manufacturer: "Tarkett",
          customManufacturer: "",
          model: "",
          lengthMm: 2000,
          widthMm: 190,
          thicknessMm: 14,
          layingPattern: "englisch_parallel",
          wastePercent: 10
        },
        future: { layers: [], furniture: [] }
      };
      state.rooms.push(newRoom);
      state.selectedRoomId = newRoom.id;
      syncUI();
      break;
    }
    visited.push(nextPt);
    curr = nextPt;
  }
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (const room of state.rooms) {
    if (!room.polygon || room.polygon.length < 3) continue;
    ctx.beginPath();
    ctx.moveTo(room.polygon[0].x, room.polygon[0].y);
    for (let i = 1; i < room.polygon.length; i++) {
      ctx.lineTo(room.polygon[i].x, room.polygon[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = room.id === state.selectedRoomId
      ? "rgba(249, 115, 22, 0.12)"
      : "rgba(148, 163, 184, 0.12)";
    ctx.fill();
  }

  for (const w of state.walls) {
    ctx.beginPath();
    ctx.moveTo(w.x1, w.y1);
    ctx.lineTo(w.x2, w.y2);
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1e293b";
    ctx.stroke();

    const lenM = dist({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }) / SCALE_PX_PER_M;
    const mx = (w.x1 + w.x2) / 2;
    const my = (w.y1 + w.y2) / 2;
    ctx.fillStyle = "#475569";
    ctx.font = "600 11px sans-serif";
    ctx.fillText(lenM.toFixed(2) + " m", mx + 4, my - 6);
  }

  if (state.drawingWallStart && state.drawingCurrentPt) {
    ctx.beginPath();
    ctx.moveTo(state.drawingWallStart.x, state.drawingWallStart.y);
    ctx.lineTo(state.drawingCurrentPt.x, state.drawingCurrentPt.y);
    ctx.lineWidth = 4;
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = "#f97316";
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const op of state.openings) {
    const w = state.walls.find(wall => wall.id === op.wallId);
    if (!w) continue;
    const px = w.x1 + (w.x2 - w.x1) * op.posRatio;
    const py = w.y1 + (w.y2 - w.y1) * op.posRatio;
    const angle = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
    const widthPx = Math.max(18, (op.widthCm / 100) * SCALE_PX_PER_M);
    const meta = OPENING_CATALOG[op.type] || { kind: "door" };

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-widthPx / 2, -4, widthPx, 8);

    if (meta.kind === "door") {
      ctx.strokeStyle = op.deductBaseboard ? "#ea580c" : "#0284c7";
      ctx.lineWidth = 2;
      ctx.strokeRect(-widthPx / 2, -4, widthPx, 8);
      ctx.beginPath();
      const dir = op.swing === "aussen" ? -1 : 1;
      ctx.arc(-widthPx / 2, 0, widthPx * 0.85, 0, dir * Math.PI / 2, dir < 0);
      ctx.stroke();
    } else {
      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 2;
      ctx.strokeRect(-widthPx / 2, -4, widthPx, 8);
      ctx.beginPath();
      ctx.moveTo(-widthPx / 2, 0);
      ctx.lineTo(widthPx / 2, 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  for (const room of state.rooms) {
    const center = getPolygonCenter(room.polygon);
    const lx = center.x + (room.label?.offsetX || 0);
    const ly = center.y + (room.label?.offsetY || 0);
    const rot = ((room.label?.rotationDeg || 0) * Math.PI) / 180;
    const stats = calcRoomBaseboard(room);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);

    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.strokeStyle = room.id === state.selectedRoomId ? "#f97316" : "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-64, -26, 128, 52, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(room.name || "Raum", 0, -8);

    ctx.fillStyle = "#334155";
    ctx.font = "600 10.5px sans-serif";
    ctx.fillText(`${stats.areaM2.toFixed(2)} m²`, 0, 7);

    ctx.fillStyle = "#c2410c";
    ctx.fillText(`Sockel: ${stats.netBaseboardLfm.toFixed(2)} m¹`, 0, 20);

    ctx.restore();
  }
}

function getCanvasPoint(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: evt.clientX - rect.left,
    y: evt.clientY - rect.top
  };
}

canvas.addEventListener("pointerdown", (e) => {
  const pt = getCanvasPoint(e);
  const snapped = { x: snap(pt.x), y: snap(pt.y) };

  if (state.activeTool === "wall") {
    state.drawingWallStart = snapped;
    state.drawingCurrentPt = snapped;
  } else if (state.activeTool === "label") {
    for (const room of state.rooms) {
      const c = getPolygonCenter(room.polygon);
      const lx = c.x + (room.label?.offsetX || 0);
      const ly = c.y + (room.label?.offsetY || 0);
      if (Math.abs(pt.x - lx) <= 68 && Math.abs(pt.y - ly) <= 30) {
        state.selectedRoomId = room.id;
        state.draggingLabelRoomId = room.id;
        state.dragOffset = { x: pt.x - lx, y: pt.y - ly };
        syncUI();
        break;
      }
    }
  } else if (state.activeTool === "door" || state.activeTool === "window") {
    const hit = nearestWall(pt);
    if (hit) {
      const typeVal = document.getElementById("openingType").value;
      const room = getSelectedRoom();
      const newOp = {
        id: "op_" + Date.now(),
        roomId: room ? room.id : null,
        wallId: hit.wall.id,
        type: typeVal,
        widthCm: Number(document.getElementById("openingWidth").value) || 90,
        heightCm: Number(document.getElementById("openingHeight").value) || 200,
        side: document.getElementById("openingSide").value,
        swing: document.getElementById("openingSwing").value,
        deductBaseboard: document.getElementById("openingDeductBaseboard").checked,
        posRatio: hit.ratio
      };
      state.openings.push(newOp);
      syncUI();
      render();
    }
  } else if (state.activeTool === "select") {
    const clickedRoom = state.rooms.find(r => pointInPolygon(pt, r.polygon));
    if (clickedRoom) {
      state.selectedRoomId = clickedRoom.id;
      syncUI();
      render();
    }
  }
});

canvas.addEventListener("pointermove", (e) => {
  const pt = getCanvasPoint(e);
  if (state.activeTool === "wall" && state.drawingWallStart) {
    state.drawingCurrentPt = { x: snap(pt.x), y: snap(pt.y) };
    render();
  } else if (state.activeTool === "label" && state.draggingLabelRoomId) {
    const room = state.rooms.find(r => r.id === state.draggingLabelRoomId);
    if (room) {
      const c = getPolygonCenter(room.polygon);
      room.label.offsetX = (pt.x - state.dragOffset.x) - c.x;
      room.label.offsetY = (pt.y - state.dragOffset.y) - c.y;
      render();
    }
  }
});

canvas.addEventListener("pointerup", () => {
  if (state.activeTool === "wall" && state.drawingWallStart && state.drawingCurrentPt) {
    if (dist(state.drawingWallStart, state.drawingCurrentPt) >= 15) {
      state.walls.push({
        id: "w_" + Date.now(),
        x1: state.drawingWallStart.x,
        y1: state.drawingWallStart.y,
        x2: state.drawingCurrentPt.x,
        y2: state.drawingCurrentPt.y
      });
      tryDetectNewRoom();
    }
    state.drawingWallStart = null;
    state.drawingCurrentPt = null;
    render();
  }
  state.draggingLabelRoomId = null;
});

function syncUI() {
  const roomSelect = document.getElementById("roomSelect");
  roomSelect.innerHTML = "";
  state.rooms.forEach(r => {
    const opt = document.createElement("option");
    opt.value = r.id;
    opt.textContent = r.name || "Raum";
    if (r.id === state.selectedRoomId) opt.selected = true;
    roomSelect.appendChild(opt);
  });

  const room = getSelectedRoom();
  if (!room) return;

  document.getElementById("roomName").value = room.name || "";
  const stats = calcRoomBaseboard(room);
  document.getElementById("statArea").textContent = `${stats.areaM2.toFixed(2)} m²`;
  document.getElementById("statPerimeter").textContent = `${stats.perimeterLfm.toFixed(2)} lfm`;
  document.getElementById("statDeduct").textContent = `-${stats.deductionLfm.toFixed(2)} lfm`;
  document.getElementById("statBaseboard").textContent = `${stats.netBaseboardLfm.toFixed(2)} lfm`;
  document.getElementById("labelAngleDisplay").textContent = `${room.label?.rotationDeg || 0}°`;

  const mat = room.material;
  document.getElementById("matCategory").value = mat.category;
  const knownManu = ["Tarkett", "Gerflor", "Inko", "Weitzer"];
  if (knownManu.includes(mat.manufacturer)) {
    document.getElementById("matManufacturerSelect").value = mat.manufacturer;
    document.getElementById("customManufacturerWrap").classList.add("hidden");
  } else {
    document.getElementById("matManufacturerSelect").value = "custom";
    document.getElementById("customManufacturerWrap").classList.remove("hidden");
    document.getElementById("matManufacturerCustom").value = mat.customManufacturer || mat.manufacturer || "";
  }
  document.getElementById("matModel").value = mat.model || "";
  document.getElementById("matLength").value = mat.lengthMm || "";
  document.getElementById("matWidth").value = mat.widthMm || "";
  document.getElementById("matThickness").value = mat.thicknessMm || "";
  document.getElementById("matWaste").value = mat.wastePercent ?? 10;
  document.getElementById("matPattern").value = mat.layingPattern || "englisch_parallel";

  const wasteFactor = 1 + (Number(mat.wastePercent) || 0) / 100;
  const neededM2 = stats.areaM2 * wasteFactor;
  let extraInfo = "";
  if (mat.lengthMm > 0 && mat.widthMm > 0) {
    const pieceM2 = (mat.lengthMm / 1000) * (mat.widthMm / 1000);
    const pieces = Math.ceil(neededM2 / pieceM2);
    extraInfo = ` • ca. <strong>${pieces} Stk.</strong> (${mat.lengthMm}×${mat.widthMm}×${mat.thicknessMm || 0} mm)`;
  }
  document.getElementById("materialCalcSummary").innerHTML =
    `Bedarf inkl. ${mat.wastePercent || 0}% Verschnitt: <strong>${neededM2.toFixed(2)} m²</strong>${extraInfo}`;

  const listEl = document.getElementById("openingsList");
  listEl.innerHTML = "";
  state.openings.filter(o => o.roomId === room.id).forEach(op => {
    const meta = OPENING_CATALOG[op.type] || { label: op.type };
    const row = document.createElement("div");
    row.className = "opening-item";
    row.innerHTML = `
      <div>
        <strong>${meta.label}</strong> (${op.widthCm}×${op.heightCm} cm)
      </div>
      <div class="opening-item-actions">
        <label title="Bei Sockelleiste abziehen">
          <input type="checkbox" ${op.deductBaseboard ? "checked" : ""} data-toggle-op="${op.id}" />
          Abzug
        </label>
        <button type="button" class="btn-danger" data-del-op="${op.id}">✕</button>
      </div>
    `;
    listEl.appendChild(row);
  });

  listEl.querySelectorAll("[data-toggle-op]").forEach(cb => {
    cb.addEventListener("change", (e) => {
      const target = state.openings.find(o => o.id === e.target.dataset.toggleOp);
      if (target) {
        target.deductBaseboard = e.target.checked;
        syncUI();
        render();
      }
    });
  });

  listEl.querySelectorAll("[data-del-op]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      state.openings = state.openings.filter(o => o.id !== e.target.dataset.delOp);
      syncUI();
      render();
    });
  });
}

document.querySelectorAll(".tool-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tool-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    state.activeTool = btn.dataset.tool;
  });
});

document.getElementById("roomSelect").addEventListener("change", (e) => {
  state.selectedRoomId = e.target.value;
  syncUI();
  render();
});

document.getElementById("roomName").addEventListener("input", (e) => {
  const room = getSelectedRoom();
  if (room) {
    room.name = e.target.value;
    syncUI();
    render();
  }
});

document.getElementById("btnRotateLabelLeft").addEventListener("click", () => {
  const room = getSelectedRoom();
  if (room) {
    room.label.rotationDeg = ((room.label.rotationDeg || 0) - 15) % 360;
    syncUI();
    render();
  }
});

document.getElementById("btnRotateLabelRight").addEventListener("click", () => {
  const room = getSelectedRoom();
  if (room) {
    room.label.rotationDeg = ((room.label.rotationDeg || 0) + 15) % 360;
    syncUI();
    render();
  }
});

document.getElementById("btnResetLabel").addEventListener("click", () => {
  const room = getSelectedRoom();
  if (room) {
    room.label = { offsetX: 0, offsetY: 0, rotationDeg: 0 };
    syncUI();
    render();
  }
});

["matCategory", "matModel", "matLength", "matWidth", "matThickness", "matWaste", "matPattern"].forEach(id => {
  document.getElementById(id).addEventListener("input", () => {
    const room = getSelectedRoom();
    if (!room) return;
    room.material.category = document.getElementById("matCategory").value;
    room.material.model = document.getElementById("matModel").value;
    room.material.lengthMm = Number(document.getElementById("matLength").value) || 0;
    room.material.widthMm = Number(document.getElementById("matWidth").value) || 0;
    room.material.thicknessMm = Number(document.getElementById("matThickness").value) || 0;
    room.material.wastePercent = Number(document.getElementById("matWaste").value) || 0;
    room.material.layingPattern = document.getElementById("matPattern").value;
    syncUI();
  });
});

document.getElementById("matManufacturerSelect").addEventListener("change", (e) => {
  const room = getSelectedRoom();
  if (!room) return;
  if (e.target.value === "custom") {
    document.getElementById("customManufacturerWrap").classList.remove("hidden");
    room.material.manufacturer = document.getElementById("matManufacturerCustom").value || "Sonstiger";
  } else {
    document.getElementById("customManufacturerWrap").classList.add("hidden");
    room.material.manufacturer = e.target.value;
  }
  syncUI();
});

document.getElementById("matManufacturerCustom").addEventListener("input", (e) => {
  const room = getSelectedRoom();
  if (room) {
    room.material.customManufacturer = e.target.value;
    room.material.manufacturer = e.target.value;
  }
});

document.getElementById("openingType").addEventListener("change", (e) => {
  const meta = OPENING_CATALOG[e.target.value];
  if (meta) {
    document.getElementById("openingDeductBaseboard").checked = meta.defaultDeduct;
  }
});

document.getElementById("btnUndo").addEventListener("click", () => {
  if (state.walls.length > 0) {
    state.walls.pop();
    render();
  }
});

document.getElementById("btnClear").addEventListener("click", () => {
  state.walls = [];
  state.rooms = [];
  state.openings = [];
  state.selectedRoomId = null;
  syncUI();
  render();
});

document.getElementById("btnExportJson").addEventListener("click", () => {
  const exportPayload = {
    app: "Aufmass_Grundriss_Planer",
    version: state.version,
    exportedAt: new Date().toISOString(),
    rooms: state.rooms.map(r => ({
      ...r,
      calculated: calcRoomBaseboard(r)
    })),
    openings: state.openings,
    walls: state.walls
  };
  const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Aufmass_Grundriss_Planer-${state.version}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

resizeCanvas();
syncUI();
render();
