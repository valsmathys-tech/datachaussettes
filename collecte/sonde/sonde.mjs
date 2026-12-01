// Sonde temporaire : quelles boutiques exposent un catalogue Shopify lisible ?
import IA from '../../site/assets/ia.js';
const D = process.argv.slice(2);
const UNI = /\b(uni|unie|plain|solid|essential|classic|basic|ribbed|côtel[ée]e?|rib)\b/i;
for (const d of D) {
  try {
    let all = [];
    for (let p = 1; p <= 4; p++) {
      const r = await fetch(`https://${d}/products.json?limit=250&page=${p}`, { headers: { 'user-agent': 'DatachaussettesBot/1.0 (projet etudiant ; catalogue public)', accept: 'application/json' } });
      if (!r.ok) { console.log(`${d} | HTTP ${r.status}`); all = null; break; }
      const j = await r.json(); if (!j.products?.length) break; all = all.concat(j.products);
    }
    if (!all) continue;
    const ch = all.filter((x) => IA.estUneChaussette(x, {})).filter((x) => x.variants.some((v) => v.available));
    const uni = ch.filter((x) => UNI.test(`${x.title} ${(x.tags || []).join(' ')}`));
    console.log(`${d} | produits ${all.length} | chaussettes dispo ${ch.length} | unies ${uni.length} | ex: ${ch.slice(0, 4).map((x) => x.title).join(' / ')}`);
  } catch (e) { console.log(`${d} | ERREUR ${e.message}`); }
}
