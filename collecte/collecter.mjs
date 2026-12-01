#!/usr/bin/env node
/*
 * DATACHAUSSETTES — robot de collecte.
 *
 * Chaque semaine, il :
 *   1. lit le catalogue public de chaque boutique listée dans sources.json ;
 *   2. garde uniquement les chaussettes (pas les lots, ni les pyjamas, ni les modèles enfant) ;
 *   3. télécharge une petite version de chaque photo nouvelle et l'analyse ;
 *   4. recalcule la note d'originalité de toute la collection ;
 *   5. met à jour le dataset (JSON pour le site, CSV pour Kaggle) et le journal.
 *
 * Utilisation :
 *   node collecte/collecter.mjs                      (collecte en ligne)
 *   node collecte/collecter.mjs --depuis fichier.json  (reconstruit depuis une collecte enregistrée)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import IA from '../site/assets/ia.js';
const { estUneChaussette, lireFiche, analyserPhoto, noterCollection, nomCouleur, scoresCriteres } = IA;

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, '..');
const FICHIER_SITE = path.join(RACINE, 'site/data/chaussettes.json');
const FICHIER_CSV = path.join(RACINE, 'dataset/chaussettes.csv');
const FICHIER_JOURNAL = path.join(RACINE, 'dataset/journal.md');
const MAX_PAR_SOURCE = Number(process.env.MAX_PAR_SOURCE || 120);
const PAUSE_MS = Number(process.env.PAUSE ?? 400); // politesse envers les boutiques
const AGENT = 'DatachaussettesBot/1.0 (projet etudiant ; catalogue public)';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const aujourdhui = new Date().toISOString().slice(0, 10);

async function lireJson(fichier, defaut) {
  try { return JSON.parse(await fs.readFile(fichier, 'utf8')); } catch { return defaut; }
}

/* ---------- 1. Catalogue d'une boutique ---------- */
async function catalogue(source) {
  if (source.type === 'happysocks') return catalogueHappySocks(source);
  let produits = [];
  for (let page = 1; page <= 8; page++) {
    const url = `https://${source.domaine}/products.json?limit=250&page=${page}`;
    const r = await fetch(url, { headers: { 'user-agent': AGENT, accept: 'application/json' } });
    if (!r.ok) throw new Error(`${source.marque} : réponse ${r.status}`);
    const { products } = await r.json();
    if (!products.length) break;
    produits = produits.concat(products);
    await pause(PAUSE_MS);
  }
  return produits;
}

/* Happy Socks n'est pas sur Shopify : on lit son plan du site (autorisé par son robots.txt),
   puis la fiche « Product » (schema.org) de chaque page produit, jusqu'à avoir assez de chaussettes. */
async function catalogueHappySocks(source) {
  const r = await fetch(`https://${source.domaine}/${source.pays_site}/sitemaps/products`, { headers: { 'user-agent': AGENT } });
  if (!r.ok) throw new Error(`${source.marque} : plan du site ${r.status}`);
  const urls = [...(await r.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const produits = [];
  let lues = 0;
  for (const url of urls) {
    if (produits.filter((x) => x.variants[0].available && estUneChaussette(x, source)).length >= MAX_PAR_SOURCE || lues >= (source.max_pages || 450)) break;
    lues++;
    try {
      const page = await fetch(url, { headers: { 'user-agent': AGENT } });
      if (!page.ok) continue;
      const html = await page.text();
      const blocs = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } });
      const p = blocs.find((b) => b && b['@type'] === 'Product');
      if (!p || !p.offers) continue;
      const images = (Array.isArray(p.image) ? p.image : [p.image]).filter(Boolean);
      const photo = images.find((x) => /_S\.png$/i.test(x)) || images[0];
      if (!photo) continue;
      produits.push({
        id: p.sku, title: p.name, handle: p.sku, product_type: p.category?.name || '', tags: [p.color || ''],
        body_html: `${p.description || ''} ${p.material || ''}`, images: [{ src: photo }], lien: url,
        variants: [{ price: String(p.offers.price), available: /InStock/i.test(p.offers.availability || '') }],
        updated_at: null,
      });
    } catch { /* page suivante */ }
    await pause(PAUSE_MS);
  }
  return produits;
}

/* ---------- 3. Analyse d'une photo ---------- */
let sharp = null;
async function analyserImage(src) {
  if (!sharp) sharp = (await import('sharp')).default;
  const r = await fetch(`${src}${src.includes('happysocks.com') ? '?format=pjpg&width=240' : '?width=240'}`, { headers: { 'user-agent': AGENT } });
  if (!r.ok) throw new Error(`image ${r.status}`);
  const tampon = Buffer.from(await r.arrayBuffer());
  const { data, info } = await sharp(tampon).resize({ width: 120 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return analyserPhoto(data, info.width, info.height);
}

/* ---------- Collecte complète ---------- */
async function collecterEnLigne(sources, cache) {
  const resultats = [];
  const erreurs = [];
  for (const source of sources) {
    try {
      const produits = (await catalogue(source))
        .filter((p) => estUneChaussette(p, source))
        .filter((p) => !source.filtre || new RegExp(source.filtre, 'i').test(`${p.product_type || ''} ${(p.tags || []).join(' ')}`))
        .filter((p) => p.variants.some((v) => v.available))
        .slice(0, MAX_PAR_SOURCE);
      for (const p of produits) {
        const fiche = lireFiche(p, source);
        let analyse = cache[fiche.image];
        if (!analyse) {
          try { analyse = await analyserImage(fiche.image); await pause(PAUSE_MS / 3); }
          catch (e) { erreurs.push(`${fiche.nom} : ${e.message}`); continue; }
        }
        if (!analyse) continue;
        resultats.push({ ...fiche, analyse });
      }
      console.log(`${source.marque} : ${produits.length} chaussettes`);
    } catch (e) {
      erreurs.push(e.message);
      console.warn(`! ${e.message}`);
    }
  }
  return { resultats, erreurs };
}

async function collecterDepuisFichier(fichier, sources) {
  const brut = await lireJson(fichier, { items: [] });
  const parId = Object.fromEntries(sources.map((s) => [s.id, s]));
  const resultats = [];
  for (const { source, product, analyse } of brut.items) {
    const s = parId[source];
    if (!s || !analyse || !estUneChaussette(product, s)) continue;
    resultats.push({ ...lireFiche(product, s), analyse });
  }
  return { resultats, erreurs: [] };
}

/* ---------- 5. Écriture ---------- */
function versCsv(fiches) {
  const colonnes = ['id', 'marque', 'pays', 'nom', 'prix', 'devise', 'lien', 'image', 'matiere', 'hauteur', 'motif', 'logo',
    'couleur_principale', 'nom_couleur', 'palette', 'nb_couleurs', 'contraste', 'saturation', 'part_neutre', 'complexite',
    'variation', 'note_brute', 'originalite', 'categorie', 'disponible', 'premiere_apparition', 'derniere_verification', 'description'];
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lignes = fiches.map((f) => {
    const a = f.analyse;
    const ligne = { ...f, ...a, couleur_principale: a.palette[0]?.hex, nom_couleur: a.palette[0] ? nomCouleur(a.palette[0].hex) : '',
      palette: a.palette.map((p) => `${p.hex}:${p.part}`).join(' ') };
    return colonnes.map((c) => esc(ligne[c])).join(',');
  });
  return [colonnes.join(','), ...lignes].join('\n') + '\n';
}

async function main() {
  let sources = await lireJson(path.join(ICI, 'sources.json'), []);
  // Essai sans rien enregistrer : ESSAI=id1,id2 node collecte/collecter.mjs
  if (process.env.ESSAI) {
    sources = sources.filter((s) => process.env.ESSAI.split(',').includes(s.id));
    const { resultats, erreurs } = await collecterEnLigne(sources, {});
    for (const s of sources) {
      const l = resultats.filter((f) => f.marque === s.marque);
      const unies = l.filter((f) => f.analyse.nb_couleurs <= 1 || f.analyse.complexite < 0.15).length;
      console.log(`ESSAI ${s.marque} : ${l.length} paires, dont ${unies} presque unies`);
      l.slice(0, 12).forEach((f) => console.log(`   - ${f.nom} | ${f.prix} ${f.devise} | ${f.hauteur} | ${f.matiere} | couleurs ${f.analyse.nb_couleurs} | ${f.image}`));
    }
    console.log(erreurs.slice(0, 10).join('\n'));
    return;
  }
  const ancien = await lireJson(FICHIER_SITE, { chaussettes: [] });
  const anciennes = Object.fromEntries(ancien.chaussettes.map((f) => [f.id, f]));
  const cache = Object.fromEntries(ancien.chaussettes.map((f) => [f.image, f.analyse]));

  const i = process.argv.indexOf('--depuis');
  const { resultats, erreurs } = i > 0
    ? await collecterDepuisFichier(path.resolve(process.argv[i + 1]), sources)
    : await collecterEnLigne(sources, cache);

  if (resultats.length < 0.5 * ancien.chaussettes.filter((f) => f.disponible).length) {
    console.error('Collecte anormalement faible : le dataset n\'est pas modifié.');
    process.exit(1);
  }

  // Fusion avec l'historique.
  const vues = new Set();
  const nouvelles = [];
  const fiches = resultats.map((f) => {
    vues.add(f.id);
    const avant = anciennes[f.id];
    if (!avant) nouvelles.push(f);
    return { ...f, disponible: true, premiere_apparition: avant?.premiere_apparition || aujourdhui, derniere_verification: aujourdhui };
  });
  // Les marques en erreur cette semaine gardent leurs fiches telles quelles.
  const marquesOk = new Set(resultats.map((f) => f.marque));
  const retirees = [];
  for (const f of ancien.chaussettes) {
    if (vues.has(f.id)) continue;
    if (!marquesOk.has(f.marque)) { fiches.push(f); continue; }
    if (f.disponible) retirees.push(f);
    const depuis = f.retiree_le || aujourdhui;
    // on garde 8 semaines d'historique des chaussettes retirées
    if ((Date.parse(aujourdhui) - Date.parse(depuis)) / 864e5 <= 56) fiches.push({ ...f, disponible: false, retiree_le: depuis });
  }

  const actives = fiches.filter((f) => f.disponible);
  noterCollection(actives);
  for (const f of actives) f.criteres = Object.fromEntries(Object.entries(scoresCriteres(f)).map(([k, v]) => [k, Math.round(v * 100) / 100]));
  fiches.sort((a, b) => (b.disponible - a.disponible) || (b.originalite ?? -1) - (a.originalite ?? -1));

  const sortie = {
    mise_a_jour: new Date().toISOString(),
    total: actives.length,
    sources: sources.map((s) => ({ marque: s.marque, pays: s.pays, site: `https://${s.domaine}`, nombre: actives.filter((f) => f.marque === s.marque).length })),
    chaussettes: fiches,
  };
  await fs.mkdir(path.dirname(FICHIER_SITE), { recursive: true });
  await fs.mkdir(path.dirname(FICHIER_CSV), { recursive: true });
  await fs.writeFile(FICHIER_SITE, JSON.stringify(sortie));
  await fs.writeFile(FICHIER_CSV, versCsv(fiches));

  const FICHIER_HISTO = path.join(RACINE, 'site/data/historique.json');
  const histo = await lireJson(FICHIER_HISTO, []);
  histo.push({ date: aujourdhui, total: actives.length, nouvelles: nouvelles.length, retirees: retirees.length });
  await fs.writeFile(FICHIER_HISTO, JSON.stringify(histo.slice(-52), null, 1));
  // Version « script » : le site s'ouvre aussi par simple double-clic, sans serveur.
  await fs.writeFile(path.join(RACINE, 'site/data/chaussettes.js'),
    `window.DATACHAUSSETTES = ${JSON.stringify(sortie)};\nwindow.DATACHAUSSETTES_HISTO = ${JSON.stringify(histo.slice(-52))};\n`);

  const journal = await fs.readFile(FICHIER_JOURNAL, 'utf8').catch(() => '# Journal des mises à jour\n\n| Date | Chaussettes | Nouvelles | Retirées | Incidents |\n|---|---|---|---|---|\n');
  await fs.writeFile(FICHIER_JOURNAL, journal + `| ${aujourdhui} | ${actives.length} | ${nouvelles.length} | ${retirees.length} | ${erreurs.length} |\n`);

  console.log(`\n${actives.length} chaussettes actives · ${nouvelles.length} nouvelles · ${retirees.length} retirées · ${erreurs.length} incidents`);
  if (erreurs.length) console.log(erreurs.slice(0, 20).join('\n'));
}

main().catch((e) => { console.error(e); process.exit(1); });
