// Zusatzmodul: Bodenbelag je Zimmer und Übersicht für die ganze Wohnung
(() => {
  const P = window.__planer, B = P.belaege;
  const $ = id => document.getElementById(id);
  const num = v => v.toFixed(2).replace(".", ",");
  const canvas = $("planCanvas");
  let down = null;

  document.head.insertAdjacentHTML("beforeend", `<style>
    #bdCard{position:fixed;left:0;right:0;bottom:0;z-index:40;max-height:55vh;overflow-y:auto;background:#1e293b;color:#f8fafc;border-radius:12px 12px 0 0;border-top:2px solid #f97316;padding:10px 12px;font-size:13px}
    #bdCard.hidden{display:none}
    #bdCard input[type=text],#bdCard select{width:100%;padding:8px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#f8fafc;margin:4px 0}
    #bdCard button{padding:5px 10px;border-radius:6px;border:1px solid #475569;background:#334155;color:#fff}
    #bdCard .r{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid #334155}
    #bdCard small{color:#94a3b8}
  </style>`);
  document.body.insertAdjacentHTML("beforeend", `<div id="bdCard" class="hidden"></div>`);
  document.querySelector(".zoom-controls").insertAdjacentHTML("beforeend", `<button id="btnSumme" type="button" title="Ganze Wohnung">Σ</button>`);

  const card = $("bdCard");
  const head = t => `<div class="r"><strong>${t}</strong><button id="bdClose" type="button">✕</button></div>`;
  function close() { card.classList.add("hidden"); P.select(null); }
  function show(html) { card.innerHTML = html; card.classList.remove("hidden"); $("bdClose").onclick = close; }

  function showRoom(r) {
    P.select(r.key);
    show(head(`${num(r.areaM2)} m² · Sockel ${num(r.sockelCm / 100)} lfm`) +
      `<input id="bdName" type="text" placeholder="Zimmername">
       <select id="bdBelag"><option value="">Belag wählen …</option>${Object.entries(B).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("")}</select>
       <select id="bdRichtung"><option value="0">Richtung 0° waagerecht</option><option value="45">Richtung 45° diagonal</option><option value="90">Richtung 90° senkrecht</option><option value="135">Richtung 135° diagonal</option></select>
       <label><input id="bdSockel" type="checkbox"> Sockelleisten mitzählen</label>`);
    $("bdName").value = r.name; $("bdBelag").value = r.belag; $("bdSockel").checked = r.mitSockel; $("bdRichtung").value = r.richtung;
    $("bdRichtung").onchange = e => P.set(r.key, "richtung", e.target.value);
    $("bdName").onchange = e => P.set(r.key, "name", e.target.value.trim());
    $("bdSockel").parentElement.insertAdjacentHTML("afterend", `<div><button id="bdVerlegen" type="button">🪵 Dieses Zimmer verlegen</button></div>`);
    $("bdVerlegen").onclick = () => window.__verlegungOpen(r.key);
    window.__boeden?.extend(card, r, () => showRoom(P.rooms().find(x => x.key === r.key)));
    if (window.__moebel) window.__moebel.extend(card, r, close);
    $("bdBelag").onchange = e => P.set(r.key, "belag", e.target.value);
    $("bdSockel").onchange = e => P.set(r.key, "sockel", e.target.checked);
  }

  function showLine(i) {
    P.select(null);
    show(head("Trennlinie") + `<button id="bdDelLine" type="button" style="margin-top:8px">🗑 Diese Trennlinie löschen</button>`);
    $("bdDelLine").onclick = () => { window.__trenn.remove(i); close(); };
  }

  function showSummary() {
    P.select(null);
    const rooms = P.allRooms();
    const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
    let html = head("Ganze Wohnung"), total = 0, sockel = 0;
    for (const [key, label] of [...Object.entries(B).map(([k, v]) => [k, v.label]), ["", "Ohne Belag"]]) {
      const list = rooms.filter(r => r.belag === key);
      if (!list.length) continue;
      const a = list.reduce((s, r) => s + r.areaM2, 0), l = list.reduce((s, r) => s + (r.mitSockel ? r.sockelCm / 100 : 0), 0);
      total += a; sockel += l;
      html += `<div class="r"><div><strong>${label}</strong><br><small>${list.map(r => esc(`${r.name} (${r.floor}) ${num(r.areaM2)}`)).join(", ")}</small></div><div style="text-align:right;white-space:nowrap">${num(a)} m²<br>${num(l)} lfm</div></div>`;
    }
    const v = id => $(id).textContent;
    html += `<div class="r"><div><strong>Aktuelles Geschoss</strong><br><small>${v("roomCountInfo")}</small></div><div style="text-align:right">Fläche ${v("valArea")}<br>Umfang ${v("valPerimeter")}<br>Sockel ${v("valSkirting")}</div></div>`;
    show(html + (rooms.length ? `<div class="r"><strong>Gesamt</strong><strong>${num(total)} m² · ${num(sockel)} lfm</strong></div>` : `<p>Noch kein geschlossener Raum.</p>`));
  }

  // Antippen im Auswahl-Werkzeug
  // ohne Fingerzähler: ein verschlucktes Loslassen (Möbel, Trennlinie) darf das Antippen nicht sperren
  document.addEventListener("pointerdown", e => { if (e.target !== canvas) return; down = e.isPrimary ? { x: e.clientX, y: e.clientY, rect: canvas.getBoundingClientRect() } : null; }, true);
  canvas.addEventListener("pointercancel", () => { down = null; });
  canvas.addEventListener("pointerup", e => {
    if (!e.isPrimary) return;
    const d = down; down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    const hit = P.tap(e.clientX - d.rect.left, e.clientY - d.rect.top);
    if (!hit) return;
    const linie = window.__trenn.hit(e.clientX - d.rect.left, e.clientY - d.rect.top);
    if (linie >= 0) return showLine(linie);
    if (hit.element) close(); else if (hit.room) showRoom(hit.room); else showSummary();
  });
  $("btnSumme").onclick = showSummary;
  document.querySelectorAll("[data-tool], [data-floor], [data-add-floor], .floor-bar").forEach(el => el.addEventListener("click", close));
})();
