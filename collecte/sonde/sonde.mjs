// Sonde temporaire n°4 : fiches produit Happy Socks + devise des boutiques Shopify candidates
const A = { 'user-agent': 'DatachaussettesBot/1.0 (projet etudiant ; catalogue public)' };
const get = async (u) => { const r = await fetch(u, { headers: A }); return [r.status, await r.text()]; };
for (const s of ['www.colorfulstandard.com', 'www.labonal.fr', 'www.bresciani.it', 'www.londonsockcompany.com']) {
  const [st, t] = await get(`https://${s}/cart.js`); console.log('DEVISE', s, st, (t.match(/"currency":"(\w+)"/) || [])[1]);
}
for (const pays of ['fr', 'eu']) {
  const [st, t] = await get(`https://www.happysocks.com/${pays}/sitemaps/products`);
  const locs = [...t.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]); console.log('PRODUITS', pays, st, locs.length, locs.slice(0, 5).join(' '));
}
for (const u of ['https://www.happysocks.com/fr/product/P006077', 'https://www.happysocks.com/fr/product/P003374']) {
  const [st, t] = await get(u); console.log('\n###', u, st, t.length);
  for (const m of t.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) console.log('LD', m[1].slice(0, 2500));
  console.log('OG', (t.match(/<meta property="og:[^>]+>/g) || []).join(' ').slice(0, 800));
}
