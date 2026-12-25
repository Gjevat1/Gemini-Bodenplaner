// Trendfloor v028 – mehrstufige, einklappbare Glas-Sidebar
// Bestehende App-Funktionen bleiben erhalten: vorhandene Bedienelemente werden nur verschoben.
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const q = selector => document.querySelector(selector);
  if ($("menuRow")) return;

  const style = document.createElement("style");
  style.id = "trendfloor-sidebar-style";
  style.textContent = " .app-header,.floor-bar,.toolbar,.metrics-bar{display:none!important} #menuRow{position:fixed;z-index:60;left:8px;top:calc(8px + env(safe-area-inset-top,0px));width:58px;max-height:calc(100dvh - 16px - env(safe-area-inset-top,0px));display:flex;flex-direction:column;gap:5px;padding:6px;overflow:auto;border:1px solid rgba(255,255,255,.24);border-radius:20px;color:#fff;background:linear-gradient(155deg,rgba(30,41,59,.88),rgba(15,23,42,.82));-webkit-backdrop-filter:blur(18px) saturate(155%);backdrop-filter:blur(18px) saturate(155%);box-shadow:0 12px 34px rgba(15,23,42,.32),inset 0 1px 0 rgba(255,255,255,.16);transition:width .26s ease} #menuRow.expanded{width:252px} #menuRow button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent} #menuToggle{flex:0 0 44px;width:100%;display:flex;align-items:center;gap:12px;padding:0 10px;border:1px solid rgba(255,255,255,.18);border-radius:13px;color:#fff;background:rgba(255,255,255,.12);text-align:left} #menuToggle .menu-icon{font-size:23px;width:24px;text-align:center} #menuToggle .menu-title{display:none;font-size:14px;font-weight:700} #menuRow.expanded #menuToggle .menu-title{display:inline} .tf-menu-group{display:flex;flex-direction:column;gap:4px} .tf-menu-head{display:flex;align-items:center;min-height:44px;width:100%;padding:0 5px;border:1px solid transparent;border-radius:13px;color:#fff;background:transparent} .tf-menu-head:hover,.tf-menu-head.open{background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.14)} .tf-menu-head.active{background:rgba(249,115,22,.86);border-color:rgba(255,255,255,.22)} .tf-menu-main{display:flex;align-items:center;gap:11px;flex:1;min-width:0;height:42px;padding:0 4px;border:0;background:transparent;color:inherit;text-align:left} .tf-menu-icon{flex:0 0 28px;text-align:center;font-size:20px} .tf-menu-label{display:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:650} #menuRow.expanded .tf-menu-label{display:inline} .tf-menu-arrow{display:none;flex:0 0 34px;height:34px;border:0;border-radius:10px;background:transparent;color:#fff;font-size:17px} #menuRow.expanded .tf-menu-arrow{display:block} .tf-menu-arrow:hover{background:rgba(255,255,255,.15)} .tf-submenu{display:none;flex-direction:column;gap:5px;margin:0 0 5px 13px;padding:7px 7px 7px 10px;border-left:1px solid rgba(255,255,255,.32);border-radius:0 0 0 8px;animation:tfMenuOpen .18s ease} .tf-submenu.open{display:flex} @keyframes tfMenuOpen{from{opacity:0;transform:translateY(-5px)}to{opacity:1;transform:translateY(0)}} .tf-submenu>*{max-width:100%;flex-shrink:0} .tf-submenu button,.tf-submenu .tool-btn,.tf-submenu .tool-action,.tf-submenu .icon-btn,.tf-submenu .floor-tab,.tf-submenu .floor-add-btn,.tf-submenu .floor-underlay-btn{min-height:37px;padding:7px 10px;border:1px solid rgba(255,255,255,.16);border-radius:10px;color:#fff;background:rgba(255,255,255,.09);font-size:13px;text-align:left;white-space:normal} .tf-submenu .tool-btn.active,.tf-submenu button.active,.tf-submenu .toggle-active,.tf-submenu .floor-tab.active{background:rgba(249,115,22,.9);border-color:rgba(255,255,255,.24);color:#fff} .tf-submenu .danger{background:rgba(153,27,27,.82)!important} .tf-submenu #projectName{width:100%;min-height:38px;padding:8px 10px;border:1px solid rgba(255,255,255,.22);border-radius:9px;color:#fff;background:rgba(15,23,42,.68);font-size:14px} .tf-submenu #floorTabs{display:flex;flex-direction:column;gap:5px} .tf-submenu .zoom-controls{position:static;display:grid;grid-template-columns:repeat(3,1fr);gap:5px} .tf-submenu .zoom-controls button{width:auto;min-height:36px;border:1px solid rgba(255,255,255,.18);border-radius:9px;background:rgba(255,255,255,.1);color:#fff} .tf-submenu .zoom-controls button.toggle-active{background:rgba(249,115,22,.9)} #menuRow:not(.expanded) .tf-menu-head{justify-content:center;padding:0} #menuRow:not(.expanded) .tf-menu-main{justify-content:center;flex:1;padding:0} #menuRow:not(.expanded) .tf-menu-arrow,#menuRow:not(.expanded) .tf-menu-label{display:none} #menuRow:not(.expanded) .tf-submenu{display:none!important} @media(prefers-reduced-motion:reduce){#menuRow,#menuRow *{animation:none!important;transition:none!important}}";
  document.head.appendChild(style);

  const row = document.createElement("nav");
  row.id = "menuRow";
  row.setAttribute("aria-label","Trendfloor Hauptmenü");
  document.body.appendChild(row);

  const toggle = document.createElement("button");
  toggle.id = "menuToggle"; toggle.type = "button";
  toggle.innerHTML = '<span class="menu-icon" aria-hidden="true">☰</span><span class="menu-title">Trendfloor Menü</span>';
  toggle.setAttribute("aria-expanded","false");
  row.appendChild(toggle);

  const groups = [];
  let activeGroup = null;
  function closeGroups(){
    groups.forEach(g=>{g.panel.classList.remove("open");g.arrow.textContent="▾";g.head.classList.remove("open");g.arrow.setAttribute("aria-expanded","false");});
    activeGroup=null;
  }
  function expand(value){
    row.classList.toggle("expanded",value);
    toggle.setAttribute("aria-expanded",String(value));
    if(!value) closeGroups();
  }
  toggle.addEventListener("click",()=>expand(!row.classList.contains("expanded")));

  function addGroup(id,icon,label,items){
    const group=document.createElement("section");group.className="tf-menu-group";
    const head=document.createElement("div");head.className="tf-menu-head";
    const main=document.createElement("button");main.type="button";main.className="tf-menu-main";
    main.innerHTML='<span class="tf-menu-icon" aria-hidden="true"></span><span class="tf-menu-label"></span>';
    main.querySelector(".tf-menu-icon").textContent=icon;
    main.querySelector(".tf-menu-label").textContent=label;
    main.setAttribute("aria-label",label);
    const arrow=document.createElement("button");arrow.type="button";arrow.className="tf-menu-arrow";
    arrow.textContent="▾";arrow.setAttribute("aria-label",label+" Untermenü öffnen");arrow.setAttribute("aria-expanded","false");
    head.append(main,arrow);
    const panel=document.createElement("div");panel.className="tf-submenu";panel.id="submenu-"+id;
    items.filter(item=>item&&item.el).forEach(item=>panel.appendChild(item.el));
    group.append(head,panel);row.appendChild(group);
    const open=()=>{
      if(!row.classList.contains("expanded")) expand(true);
      const shouldOpen=!panel.classList.contains("open");
      closeGroups();
      if(shouldOpen){panel.classList.add("open");head.classList.add("open");arrow.textContent="▴";arrow.setAttribute("aria-expanded","true");activeGroup=id;}
    };
    main.addEventListener("click",open);
    arrow.addEventListener("click",open);
    groups.push({id,head,panel,arrow});
  }

  const tool = name=>q('[data-tool="'+name+'"]');
  const item=(el,label)=>({el,label});
  const zoom=q(".zoom-controls");
  addGroup("projekt","📁","Projekt",[
    item($("projectName")),item($("btnProjects")),item($("btnBvhSettings"))
  ]);
  addGroup("geschoss","🏢","Geschosse",[
    item($("floorTabs")),item(q('[data-add-floor="ug"]')),item(q('[data-add-floor="og"]')),
    item($("btnToggleUnderlay")),item($("btnClear"))
  ]);
  addGroup("zeichnen","✏️","Zeichnen",[
    item(tool("wall")),item(tool("door")),item(tool("window")),item(tool("note")),
    item(tool("select")),item($("btnWallSettings")),item($("btnTrenn"))
  ]);
  addGroup("boden","🪵","Boden & Material",[
    item(tool("pattern")),item($("btnVerlegung")),item($("btnSumme")),item($("btnRoomsMaterial"))
  ]);
  const viewItems=[item($("btnUndo")),item($("btnSnap")),item($("btnToggleDims"))];
  if(zoom) viewItems.push(item(zoom));
  addGroup("ansicht","👁","Ansicht & Zoom",viewItems);

  row.addEventListener("click",event=>{
    const control=event.target.closest(".tf-submenu button");
    if(control && control.matches("[data-tool]")) {
      window.setTimeout(()=>{closeGroups();expand(false);},80);
    }
  });
  document.addEventListener("pointerdown",event=>{
    if(!row.contains(event.target) && activeGroup) closeGroups();
  },true);
})();
