// Sonde temporaire n°2 : Happy Socks expose-t-il un catalogue public lisible (en respectant robots.txt) ?
const A = { 'user-agent': 'DatachaussettesBot/1.0 (projet etudiant ; catalogue public)' };
async function voir(u, n = 600) {
  try { const r = await fetch(u, { headers: A, redirect: 'follow' }); const t = await r.text();
    console.log(`\n### ${u} -> ${r.status} ${r.url} ${t.length} car. type=${r.headers.get('content-type')}`);
    console.log(t.slice(0, n).replace(/\s+/g, ' '));
    const m = t.match(/__NEXT_DATA__|application\/ld\+json|centra|shopify|magento|demandware|algolia/gi); console.log('INDICES', [...new Set(m || [])].join(','));
    return t;
  } catch (e) { console.log(`### ${u} ERREUR ${e.message}`); }
}
await voir('https://www.happysocks.com/robots.txt', 2000);
await voir('https://www.happysocks.com/sitemap.xml', 1500);
const t = (await voir('https://www.happysocks.com/fr/', 300)) || '';
const ld = t.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/); if (ld) console.log('LD', ld[1].slice(0, 1000));
