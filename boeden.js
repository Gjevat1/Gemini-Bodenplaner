// Eigene Böden: Name, Art, Farbe, Länge x Breite (auf diesem Gerät gespeichert)
(() => {
  const KEY = "bodenplan-eigene-belaege", B = window.__planer.belaege;
  const ART = { holz: ["Holz", "plank-0"], keramik: ["Keramik / Fliese", "grid"], vinyl: ["Vinylboden", "plank-0"], teppich: ["Teppich", "none"] };
  let eigene = {};
  try { eigene = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  Object.assign(B, eigene);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(eigene)); return true; } catch (e) { return false; } };
  window.__boeden = {
    extend(card, room, neu) {
      const sel = card.querySelector("#bdBelag");
      sel.insertAdjacentHTML("afterend", `<div><button type="button" id="ebNeu">+ Eigenen Boden eintragen</button>${eigene[room.belag] ? ` <button type="button" id="ebDel">🗑 Diesen Boden löschen</button>` : ""}</div>
        <div id="ebForm" style="display:none;margin:6px 0">
          <input type="text" id="ebName" placeholder="Name, z. B. Badfliese grau">
          <select id="ebArt">${Object.entries(ART).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join("")}</select>
          <label>Farbe <input type="color" id="ebFarbe" value="#94a3b8"></label>
          <div style="display:flex;gap:6px"><input type="text" inputmode="decimal" id="ebL" placeholder="Länge cm"><input type="text" inputmode="decimal" id="ebB" placeholder="Breite cm"></div>
          <button type="button" id="ebOk">Speichern und verwenden</button> <small id="ebInfo"></small>
        </div>`);
      const q = id => card.querySelector("#" + id), zahl = id => Number(q(id).value.replace(",", "."));
      q("ebNeu").onclick = () => { q("ebForm").style.display = "block"; };
      q("ebOk").onclick = () => {
        const name = q("ebName").value.replace(/[<>&"]/g, "").trim(), len = zahl("ebL"), wid = zahl("ebB"), art = q("ebArt").value;
        if (!name || !(len >= 5) || !(wid >= 5)) { q("ebInfo").textContent = "Bitte Name, Länge und Breite (ab 5 cm) eintragen."; return; }
        const n = parseInt(q("ebFarbe").value.slice(1), 16), id = "eigen" + Date.now();
        eigene[id] = B[id] = { label: name, rgb: `${n >> 16},${(n >> 8) & 255},${n & 255}`, muster: ART[art][1], art, len, wid };
        if (!save()) alert("Der Boden konnte nicht dauerhaft gespeichert werden.");
        window.__planer.set(room.key, "belag", id); neu();
      };
      if (q("ebDel")) q("ebDel").onclick = () => {
        if (!confirm("Diesen Boden in allen Räumen entfernen?")) return;
        delete eigene[room.belag]; delete B[room.belag]; save();
        window.__planer.set(room.key, "belag", ""); neu();
      };
    }
  };
  window.__moebelApi.render();
})();
