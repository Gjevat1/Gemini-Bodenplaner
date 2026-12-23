// v016-calc.js — Isolierter Gebinde- & Reserve-Rechner (keine Eingriffe in Wand-/Löschlogik)
(function (global) {
  'use strict';

  function calcV016Packages(areaM2, packM2, reservePct) {
    const netArea = Math.max(0, Number(areaM2) || 0);
    const packArea = Math.max(0.01, Number(packM2) || 1);
    const reserve = Math.max(0, Number(reservePct) || 0);

    const grossArea = netArea * (1 + reserve / 100);
    const packs = grossArea > 0 ? Math.ceil(grossArea / packArea) : 0;
    const boughtArea = packs * packArea;
    const surplusArea = Math.max(0, boughtArea - netArea);

    return {
      netArea: Number(netArea.toFixed(2)),
      grossArea: Number(grossArea.toFixed(2)),
      packs,
      boughtArea: Number(boughtArea.toFixed(2)),
      surplusArea: Number(surplusArea.toFixed(2))
    };
  }

  global.calcV016Packages = calcV016Packages;
})(window);
