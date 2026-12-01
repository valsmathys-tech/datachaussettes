// Sonde temporaire n°3 : plan du site Happy Socks et données produit (ld+json)
const A = { 'user-agent': 'DatachaussettesBot/1.0 (projet etudiant ; catalogue public)' };
const get = async (u) => { const r = await fetch(u, { headers: A }); return [r.status, await r.text()]; };
const [, robots] = await get('https://www.happysocks.com/robots.txt');
const sm = robots.split('\n').filter((l) => /sitemap/i.test(l)); console.log('SITEMAPS', sm.join(' | '));
console.log('DISALLOW *', robots.split('User-agent: *')[1]?.slice(0, 600).replace(/\s+/g, ' '));
for (const l of sm.slice(0, 3)) {
  const u = l.split(/:\s*/).slice(1).join(':').trim(); const [st, t] = await get(u);
  console.log(`\n### ${u} ${st} ${t.length}`); console.log(t.slice(0, 800).replace(/\s+/g, ' '));
  const locs = [...t.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]); console.log('LOCS', locs.length, locs.slice(0, 15).join(' '));
}
const [, fr] = await get('https://www.happysocks.com/fr/');
for (const m of fr.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) console.log('LD-ACCUEIL', m[1].slice(0, 500));
const liens = [...new Set([...fr.matchAll(/href="(\/fr\/[^"#?]+)"/g)].map((m) => m[1]))]; console.log('LIENS', liens.length, liens.slice(0, 80).join(' '));
