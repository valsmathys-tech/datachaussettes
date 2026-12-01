/* DATACHAUSSETTES — l'application (une seule page, quatre écrans). */
(function () {
'use strict';
const { PALETTE, recommander, nomCouleur, CRITERES, CATEGORIES, ENVIES, HUMEURS, HARMONIES } = window.IA;
const DATA = window.DATACHAUSSETTES;
const HISTO = window.DATACHAUSSETTES_HISTO || [];

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const img = (src, w = 500) => `${src}?width=${w}`;
const prix = (f) => (f.prix == null ? '' : new Intl.NumberFormat('fr-FR', { style: 'currency', currency: f.devise || 'EUR' }).format(f.prix));
const dateFr = (iso, court) => new Date(iso).toLocaleDateString('fr-FR', court ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'long', year: 'numeric' });
const stocker = { lire(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, ecrire(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

if (!DATA) { document.body.prepend(h('<p style="padding:24px">Le dataset n\'a pas pu être chargé.</p>')); return; }
const actives = DATA.chaussettes.filter((f) => f.disponible);
const parId = new Map(DATA.chaussettes.map((f) => [f.id, f]));

/* ---------- Petits messages ---------- */
let minuteur;
function toast(texte) {
  const t = $('#toast');
  t.textContent = texte; t.hidden = false;
  clearTimeout(minuteur); minuteur = setTimeout(() => { t.hidden = true; }, 2200);
}

/* ---------- Bibliothèque (favoris, gardés sur l'appareil) ---------- */
let favoris = new Set(stocker.lire('datachaussettes-favoris', []));
const COEUR = '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-5-6 5z"/></svg>';
function basculerFavori(id, bouton) {
  const ajout = !favoris.has(id);
  ajout ? favoris.add(id) : favoris.delete(id);
  stocker.ecrire('datachaussettes-favoris', [...favoris]);
  $$(`.coeur[data-id="${CSS.escape(id)}"]`).forEach((b) => b.setAttribute('aria-pressed', favoris.has(id)));
  if (bouton) { bouton.classList.remove('pop'); void bouton.offsetWidth; bouton.classList.add('pop'); }
  if (navigator.vibrate) try { navigator.vibrate(12); } catch {}
  toast(ajout ? 'Gardée dans ta bibliothèque' : 'Retirée de ta bibliothèque');
  majCompteur();
  if (ecranActuel === 'bibliotheque') rendreBibliotheque();
}
function majCompteur() { const c = $('#compteur-fav'); c.textContent = favoris.size; c.hidden = !favoris.size; }

/* ---------- Cartes ---------- */
function bandeau(f) {
  return f.originalite != null
    ? `<div class="jauge"><span class="badge ${esc(f.categorie)}">${esc(f.categorie)}</span><span class="barre"><i style="width:${f.originalite}%"></i></span><span>${f.originalite}</span></div>`
    : '<div class="jauge">Plus en vente</div>';
}
function coeur(f) { return `<button class="coeur" data-id="${esc(f.id)}" aria-pressed="${favoris.has(f.id)}" aria-label="Garder cette paire">${COEUR}</button>`; }
function brancher(el, f, reco) {
  const ouvrir = () => ouvrirFiche(f, reco);
  $('.photo', el).addEventListener('click', ouvrir);
  $$('.ouvrir', el).forEach((b) => b.addEventListener('click', ouvrir));
  $('.coeur', el).addEventListener('click', (e) => { e.stopPropagation(); basculerFavori(f.id, e.currentTarget); });
  return el;
}
function carteReco(r, rang) {
  const f = r.fiche;
  return brancher(h(`
    <article class="carte">
      <div class="photo"><img loading="lazy" src="${img(f.image, 600)}" alt="${esc(f.nom)}, ${esc(f.marque)}"></div>
      ${coeur(f)}
      <div class="corps">
        <div class="regle">Match · ${esc(r.regle)}</div>
        <p class="pourquoi">${esc(r.pourquoi)}</p>
        <div class="meta"><span><span class="nom">${esc(f.nom)}</span><span class="marque">${esc(f.marque)}</span></span><span class="prix">${prix(f)}</span></div>
        ${bandeau(f)}
        <a class="bouton plein" href="${esc(f.lien)}" target="_blank" rel="noopener">Voir chez ${esc(f.marque)} ↗</a>
      </div>
    </article>`), f, r);
}
function carteGrille(f) {
  return brancher(h(`
    <article class="carte ${f.disponible ? '' : 'retiree'}">
      <div class="photo"><img loading="lazy" src="${img(f.image, 360)}" alt="${esc(f.nom)}, ${esc(f.marque)}"></div>
      ${coeur(f)}
      <div class="corps ouvrir" role="button" tabindex="0">
        <div class="meta"><span class="nom">${esc(f.nom)}</span></div>
        <div class="meta"><span class="marque">${esc(f.marque)}</span><span class="prix">${prix(f)}</span></div>
        ${bandeau(f)}
      </div>
    </article>`), f);
}

/* ---------- Fiche produit (panneau) ---------- */
const fiche = $('#fiche');
$('.fermer', fiche).addEventListener('click', () => fiche.close());
fiche.addEventListener('click', (e) => { if (e.target === fiche) fiche.close(); });
fermerEnGlissant(fiche);
function ouvrirFiche(f, reco) {
  const a = f.analyse, crit = f.criteres || {};
  const lecture = f.originalite >= 100 ? 'La paire la plus originale du dataset.' : f.originalite <= 0 ? 'La paire la plus classique du dataset.' : `Plus originale que ${f.originalite} % des paires du dataset.`;
  $('.contenu', fiche).innerHTML = `
    <div class="photo-fiche"><img src="${img(f.image, 900)}" alt="${esc(f.nom)}"></div>
    <div class="entete-fiche"><div class="marque-pays">${esc(f.marque)} · ${esc(f.pays)} · ${prix(f)}</div><h2 class="titre">${esc(f.nom)}</h2></div>
    ${reco ? `<div class="raison">${reco.cercle ? roue(reco.cercle, 84) : ''}<div><b>${esc(reco.regle)}</b>${esc(reco.pourquoi)}</div></div>` : ''}
    ${f.originalite != null ? `<div class="note-grande"><b>${f.originalite}</b><div><span class="badge ${esc(f.categorie)}">${esc(f.categorie)}</span><small>${lecture}</small></div></div>` : ''}
    <div class="etiquette">Couleurs lues par l'IA</div>
    <div class="palette-fiche">${a.palette.map((p) => `<span style="background:${p.hex};flex:${p.part}"></span>`).join('')}</div>
    <div class="palette-noms">${a.palette.map((p) => `${nomCouleur(p.hex)} ${Math.round(p.part * 100)} %`).join(' · ')}</div>
    <div class="etiquette">Ce qui fait la note</div>
    <div class="criteres">${CRITERES.map((c) => `<div class="jauge"><span>${c.nom}</span><span class="barre"><i style="width:${Math.round((crit[c.cle] || 0) * 100)}%"></i></span></div>`).join('')}</div>
    <dl class="infos">
      <dt>Matière</dt><dd>${esc(f.matiere)}</dd>
      <dt>Hauteur</dt><dd>${esc(f.hauteur)}</dd>
      <dt>Motif</dt><dd>${esc(f.motif || 'uni ou discret')}</dd>
      <dt>Dans le dataset</dt><dd>depuis le ${dateFr(f.premiere_apparition)}</dd>
    </dl>
    ${f.description ? `<p class="description">${esc(f.description)}…</p>` : ''}
    <div class="actions">${coeur(f)}${f.disponible ? `<a class="bouton plein" href="${esc(f.lien)}" target="_blank" rel="noopener">Voir chez ${esc(f.marque)} ↗</a>` : '<span class="bouton contour" style="margin:0">Plus en vente</span>'}</div>`;
  $('.actions .coeur', fiche).addEventListener('click', (e) => basculerFavori(f.id, e.currentTarget));
  fiche.scrollTop = 0;
  fiche.showModal();
}
function fermerEnGlissant(d) {
  let y0 = null;
  d.addEventListener('touchstart', (e) => { y0 = d.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  d.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const dy = e.touches[0].clientY - y0;
    if (dy > 0) d.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  d.addEventListener('touchend', (e) => {
    if (y0 == null) return;
    const dy = e.changedTouches[0].clientY - y0;
    d.style.transform = '';
    if (dy > 110) d.close();
    y0 = null;
  });
}

/* ---------- Silhouette ---------- */
function silhouette(t, active, mini) {
  const z = (p) => `class="zone ${active === p ? 'active' : ''}" data-partie="${p}"`;
  const trait = 'stroke="#111111" stroke-width="1.8" stroke-linejoin="miter"';
  return `<svg viewBox="0 0 200 400" role="img" aria-label="Haut ${nomCouleur(t.haut)}, bas ${nomCouleur(t.bas)}, chaussures ${nomCouleur(t.chaussures)}">
    <g ${z('haut')}><path d="M64 22 Q100 10 136 22 L168 40 L176 140 L150 142 L142 70 L142 156 L58 156 L58 70 L50 142 L24 140 L32 40 Z" fill="${t.haut}" ${trait}/></g>
    <g ${z('bas')}><path d="M60 154 H140 L138 326 H104 L100 196 L96 326 H62 Z" fill="${t.bas}" ${trait}/></g>
    <g><rect x="66" y="326" width="28" height="26" fill="${t.chaussette || '#ffffff'}" ${trait}/><rect x="106" y="326" width="28" height="26" fill="${t.chaussette || '#ffffff'}" ${trait}/>
      ${t.chaussette || mini ? '' : '<text x="100" y="345" text-anchor="middle" font-family="IBM Plex Mono,monospace" font-size="15" fill="#111111">?</text>'}</g>
    <g ${z('chaussures')}><path d="M64 352 H96 V372 H48 Q48 352 64 352Z" fill="${t.chaussures}" ${trait}/><path d="M104 352 H136 Q152 352 152 372 H104Z" fill="${t.chaussures}" ${trait}/></g>
  </svg>`;
}


/* ---------- Cercle chromatique des peintres ---------- */
const CERCLE = ['#d0202b', '#e4482a', '#ec6a1e', '#f29a1f', '#f3c623', '#9bbf2a', '#2f8a4c', '#1f8a8a', '#2456c9', '#4b3fa0', '#6b3fa0', '#a02f6e'];
function roue(info, taille = 110) {
  const R = 50, r = 34, c = 60;
  const pt = (angle, rayon) => { const t = (angle - 90) * Math.PI / 180; return [c + rayon * Math.cos(t), c + rayon * Math.sin(t)]; };
  const arc = (i) => {
    const a0 = i * 30 - 15, a1 = a0 + 30;
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R), [x2, y2] = pt(a1, r), [x3, y3] = pt(a0, r);
    return `<path d="M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r} ${r} 0 0 0 ${x3} ${y3}Z" fill="${CERCLE[i]}"/>`;
  };
  let marques = '';
  if (info) {
    const avec = info.tenue.find((p) => p.piece === info.avec);
    if (avec && info.chaussette != null) {
      const [x0, y0] = pt(avec.cercle, r - 4), [x1, y1] = pt(info.chaussette, r - 4);
      marques += `<path d="M${x0} ${y0}L${c} ${c}L${x1} ${y1}" fill="none" stroke="#111111" stroke-width="1.6"/>`;
    }
    info.tenue.forEach((p) => { const [x, y] = pt(p.cercle, R + 6); marques += `<circle cx="${x}" cy="${y}" r="4.5" fill="${p.hex}" stroke="#111111" stroke-width="1.2"/>`; });
    if (info.chaussette != null) {
      const [x, y] = pt(info.chaussette, R + 6);
      marques += `<circle cx="${x}" cy="${y}" r="7" fill="${info.chaussetteHex}" stroke="#111111" stroke-width="3"/>`;
    }
  }
  return `<svg class="roue" viewBox="-6 -6 132 132" width="${taille}" height="${taille}" role="img" aria-label="Cercle chromatique">${CERCLE.map((_, i) => arc(i)).join('')}<circle cx="${c}" cy="${c}" r="${r - 1}" fill="var(--fond-roue, #f7f6f2)"/>${marques}</svg>`;
}

/* ---------- Photos de la marque ---------- */
const PHOTO = (n) => `assets/photos/${n}.jpg`;
// point à garder visible quel que soit le recadrage : les chaussettes (x, y en % de la photo)
const FOCUS = { 'rouges-croisees': [55, 52], 'roses-vernis': [45, 45], 'draps-rouges': [45, 55], 'cobalt-chaise': [62, 55], escalier: [58, 50],
  rangement: [50, 82], 'ajourees-fauteuil': [50, 50], 'rouges-retrousse': [40, 65] };
const cadre = (n) => { const [x, y] = FOCUS[n] || [38, 42]; return `object-position:${x}% ${y}%`; };
const SERIE = [['jambe-rouge', 355], ['jambe-orange', 24], ['jambe-jaune', 50], ['jambe-vert', 140], ['jambe-bleu', 226], ['jambe-violet', 272], ['jambe-rose', 328]];
function teinte(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let hh = 0; if (d) hh = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (hh * 60 + 360) % 360, s, l };
}
function photoSerie(hex) {
  const t = teinte(hex);
  if (t.s < 0.22 || t.l < 0.12 || t.l > 0.9 || (t.h > 12 && t.h < 48 && t.l < 0.4)) return t.l > 0.55 ? 'ajourees-fauteuil' : 'rangement';
  return SERIE.reduce((m, x) => { const dd = Math.min(Math.abs(t.h - x[1]), 360 - Math.abs(t.h - x[1])); return dd < m[1] ? [x[0], dd] : m; }, ['', 999])[0];
}

/* ---------- Écran 1 : Décris ton outfit ---------- */
const tenue = Object.assign({ haut: '#e6dcc6', bas: '#1b2547', chaussures: '#16171a', envie: 'equilibree', humeur: '', motifs: false, hauteur: '', budget: 0 }, stocker.lire('datachaussettes-tenue', {}));
let partie = 'haut';
let propositions = [];

function majAtelier() {
  $('#scene').innerHTML = silhouette({ ...tenue, chaussette: null }, partie) + '<span class="indication">Touche une partie de la tenue</span>';
  $$('#scene .zone').forEach((g) => g.addEventListener('click', () => choisirPartie(g.dataset.partie)));
  $$('.parties button').forEach((b) => {
    const p = b.dataset.partie;
    b.setAttribute('aria-selected', p === partie);
    $('i', b).style.background = tenue[p];
    $('b', b).textContent = nomCouleur(tenue[p]);
  });
  $$('#nuancier .pastille').forEach((b) => b.setAttribute('aria-pressed', b.dataset.hex === tenue[partie]));
  stocker.ecrire('datachaussettes-tenue', { haut: tenue.haut, bas: tenue.bas, chaussures: tenue.chaussures, envie: tenue.envie, humeur: tenue.humeur });
}
function choisirPartie(p) {
  partie = p;
  majAtelier();
  const choisi = $(`#nuancier .pastille[data-hex="${tenue[p]}"]`);
  if (choisi) choisi.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
}
function initAtelier() {
  const n = $('#nuancier');
  PALETTE.forEach((p) => {
    const b = h(`<button class="pastille" style="background:${p.hex}" data-hex="${p.hex}" aria-label="${p.nom}" aria-pressed="false"></button>`);
    b.addEventListener('click', () => { tenue[partie] = p.hex; majAtelier(); toast(`${{ haut: 'Haut', bas: 'Bas', chaussures: 'Chaussures' }[partie]} : ${p.nom}`); });
    n.append(b);
  });
  $$('.parties button').forEach((b) => b.addEventListener('click', () => choisirPartie(b.dataset.partie)));
  $$('#envie button').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.envie === tenue.envie);
    b.addEventListener('click', () => { tenue.envie = b.dataset.envie; $$('#envie button').forEach((x) => x.setAttribute('aria-pressed', x === b)); majAtelier(); });
  });
  const zh = $('#humeur');
  [['', 'Peu importe'], ...Object.entries(HUMEURS).map(([k, v]) => [k, v.nom])].forEach(([k, nom]) => {
    const b = h(`<button data-humeur="${k}" aria-pressed="${tenue.humeur === k}">${esc(nom)}</button>`);
    b.addEventListener('click', () => { tenue.humeur = k; $$('button', zh).forEach((x) => x.setAttribute('aria-pressed', x === b)); majAtelier(); });
    zh.append(b);
  });
  $('#motifs').addEventListener('change', (e) => { tenue.motifs = e.target.checked; });
  $$('#hauteur button').forEach((b) => b.addEventListener('click', () => { tenue.hauteur = b.dataset.v; $$('#hauteur button').forEach((x) => x.setAttribute('aria-pressed', x === b)); }));
  $('#budget').addEventListener('input', (e) => { const v = Number(e.target.value); tenue.budget = v >= 60 ? 0 : v; $('#budget-val').textContent = tenue.budget ? `${tenue.budget} € max` : 'sans limite'; });
  $('#lancer').addEventListener('click', () => { lancer(); history.pushState(null, '', '#resultats'); });
  $('#retour').addEventListener('click', () => history.back());
  $('#autre').addEventListener('click', () => history.back());
  $('#partager').addEventListener('click', partager);
  $('#carrousel').addEventListener('scroll', () => requestAnimationFrame(suivreCarrousel), { passive: true });
  majAtelier();
}
function lancer() {
  propositions = recommander(actives, tenue, 6);
  const c = $('#carrousel');
  c.innerHTML = '';
  if (!propositions.length) c.append(h('<p class="vide">Pas encore de match. Élargis le budget ou la hauteur dans « Plus d\'options ».</p>'));
  propositions.forEach((r, i) => c.append(carteReco(r, i + 1)));
  $('#points').innerHTML = propositions.map(() => '<i></i>').join('');
  $('#resume').textContent = `${ENVIES[tenue.envie].nom}${tenue.humeur ? ' · ' + HUMEURS[tenue.humeur].nom.toLowerCase() : ''} · ${nomCouleur(tenue.haut)}, ${nomCouleur(tenue.bas)}, ${nomCouleur(tenue.chaussures)}`;
  c.scrollLeft = 0;
  afficherResultats(true);
  suivreCarrousel(true);
}
let indexActif = -1;
function suivreCarrousel(force) {
  const c = $('#carrousel');
  const cartes = $$('.carte', c);
  if (!cartes.length) { $('#mini-scene').innerHTML = `<img src="${PHOTO('escalier')}" style="${cadre('escalier')}" alt="">`; return; }
  const i = Math.round(c.scrollLeft / (cartes[0].offsetWidth + 12));
  if (i === indexActif && force !== true) return;
  indexActif = Math.max(0, Math.min(i, cartes.length - 1));
  const r = propositions[indexActif];
  $$('#points i').forEach((p, k) => p.classList.toggle('actif', k === indexActif));
  const hex = r.fiche.analyse.palette[0].hex;
  $('#mini-scene').innerHTML = `<img src="${PHOTO(photoSerie(hex))}" style="${cadre(photoSerie(hex))}" alt="Une chaussette ${esc(nomCouleur(hex))} portée avec un mocassin noir">` + roue(r.cercle, 84) +
    `<div class="tags"><span>${esc(r.fiche.marque)} · ${prix(r.fiche)}</span><span>${esc(nomCouleur(hex))}</span><span class="m">Match · ${esc(r.regle)}</span></div>`;
}
async function partager() {
  const lien = `${location.origin}${location.pathname}#tenue=${[tenue.haut, tenue.bas, tenue.chaussures].map((x) => x.slice(1)).join('-')}-${tenue.envie}`;
  const texte = `Mes chaussettes pour un haut ${nomCouleur(tenue.haut)}, un bas ${nomCouleur(tenue.bas)} et des chaussures ${nomCouleur(tenue.chaussures)}, choisies par Datachaussettes.`;
  try {
    if (navigator.share) { await navigator.share({ title: 'Datachaussettes', text: texte, url: lien }); return; }
    await navigator.clipboard.writeText(lien);
    toast('Lien copié');
  } catch (e) { if (e && e.name !== 'AbortError') toast('Partage impossible ici'); }
}
function afficherResultats(oui) {
  $('#atelier').hidden = oui;
  $('#resultats').hidden = !oui;
  window.scrollTo(0, 0);
}

/* ---------- Écran 2 : Chaussettes ---------- */
const filtre = { texte: '', categorie: '', couleur: '', marque: '', hauteur: '', tri: 'orig' };
let limite = 40;
const couleursDe = new Map(DATA.chaussettes.map((f) => [f.id, f.analyse.palette.slice(0, 2).map((p) => nomCouleur(p.hex))]));
function puces(zone, options, cle, apres) {
  zone.innerHTML = '';
  options.forEach(([v, libelle]) => {
    const b = h(`<button aria-pressed="${filtre[cle] === v}">${esc(libelle)}</button>`);
    b.addEventListener('click', () => { filtre[cle] = v; $$('button', zone).forEach((x) => x.setAttribute('aria-pressed', x === b)); apres(); });
    zone.append(b);
  });
}
function initCatalogue() {
  const relancer = () => { limite = 40; rendreCatalogue(); };
  puces($('#f-categorie'), [['', 'Toutes'], ...CATEGORIES.map((c) => [c.nom, c.nom])], 'categorie', relancer);
  const marques = [...new Set(actives.map((f) => f.marque))].sort();
  const majFiltres = () => {
    puces($('#f-marque'), [['', 'Toutes'], ...marques.map((m) => [m, m])], 'marque', compter);
    puces($('#f-hauteur'), [['', 'Toutes'], ['socquette', 'Socquette'], ['courte', 'Courte'], ['mi-mollet', 'Mi-mollet'], ['haute', 'Haute']], 'hauteur', compter);
    puces($('#f-tri'), [['orig', 'Les plus originales'], ['classique', 'Les plus classiques'], ['prix', 'Prix croissant'], ['recent', 'Nouveautés']], 'tri', compter);
    const zc = $('#f-couleur'); zc.innerHTML = '';
    PALETTE.forEach((p) => {
      const b = h(`<button class="pastille" style="background:${p.hex}" aria-label="${p.nom}" aria-pressed="${filtre.couleur === p.nom}"></button>`);
      b.addEventListener('click', () => { filtre.couleur = filtre.couleur === p.nom ? '' : p.nom; $$('.pastille', zc).forEach((x) => x.setAttribute('aria-pressed', x === b && filtre.couleur === p.nom)); compter(); });
      zc.append(b);
    });
  };
  const compter = () => { $('#f-ok').textContent = `Voir ${liste().length} paires`; };
  $('#ouvrir-filtres').addEventListener('click', () => { majFiltres(); compter(); $('#filtres').showModal(); });
  $('#f-ok').addEventListener('click', () => { $('#filtres').close(); relancer(); });
  $('#f-raz').addEventListener('click', () => { Object.assign(filtre, { couleur: '', marque: '', hauteur: '', tri: 'orig' }); majFiltres(); compter(); });
  $('#filtres').addEventListener('close', relancer);
  $('#filtres').addEventListener('click', (e) => { if (e.target.id === 'filtres') $('#filtres').close(); });
  fermerEnGlissant($('#filtres'));
  $('#f-texte').addEventListener('input', (e) => { filtre.texte = e.target.value.trim().toLowerCase(); relancer(); });
  $('#plus').addEventListener('click', () => { limite += 40; rendreCatalogue(); });
}
function liste() {
  const l = actives.filter((f) =>
    (!filtre.categorie || f.categorie === filtre.categorie) && (!filtre.marque || f.marque === filtre.marque) &&
    (!filtre.hauteur || f.hauteur === filtre.hauteur) && (!filtre.couleur || couleursDe.get(f.id).includes(filtre.couleur)) &&
    (!filtre.texte || `${f.nom} ${f.marque} ${f.matiere} ${f.motif || ''} ${couleursDe.get(f.id).join(' ')}`.toLowerCase().includes(filtre.texte)));
  const t = { orig: (a, b) => b.originalite - a.originalite, classique: (a, b) => a.originalite - b.originalite,
    prix: (a, b) => (a.prix ?? 1e9) - (b.prix ?? 1e9), recent: (a, b) => b.premiere_apparition.localeCompare(a.premiere_apparition) || b.originalite - a.originalite };
  return l.sort(t[filtre.tri]);
}
function rendreCatalogue() {
  const l = liste();
  const n = ['couleur', 'marque', 'hauteur'].filter((k) => filtre[k]).length + (filtre.tri !== 'orig' ? 1 : 0);
  $('#nb-filtres').textContent = n || '';
  $('#nb').textContent = `${l.length} paire${l.length > 1 ? 's' : ''}`;
  const g = $('#grille'); g.innerHTML = '';
  if (!l.length) g.append(h('<p class="vide">Aucune paire ne correspond. Essaie d\'enlever un filtre.</p>'));
  l.slice(0, limite).forEach((f) => g.append(carteGrille(f)));
  $('#plus').hidden = l.length <= limite;
}

/* ---------- Écran 3 : Bibliothèque ---------- */
function rendreBibliotheque() {
  const g = $('#grille-fav'); g.innerHTML = '';
  const l = [...favoris].map((id) => parId.get(id)).filter(Boolean);
  if (!l.length) {
    g.append(h(`<div class="vide"><img src="${PHOTO('escalier')}" style="${cadre('escalier')}" alt="Des chaussettes dépareillées sur un escalier"><p>Ta bibliothèque est vide. Garde une paire pour la retrouver ici.</p><a class="bouton lime" href="#outfit">Trouver ma paire</a></div>`));
    return;
  }
  l.forEach((f) => g.append(carteGrille(f)));
}

/* ---------- Écran 4 : Méthode ---------- */
function rendreMethode() {
  $('#m-total').textContent = actives.length;
  $('#m-maj').textContent = dateFr(DATA.mise_a_jour);
  $('#m-sources').innerHTML = DATA.sources.filter((s) => s.nombre).map((s) => `<tr><td><a href="${esc(s.site)}" target="_blank" rel="noopener">${esc(s.marque)} ↗</a></td><td>${esc(s.pays)}</td><td>${s.nombre}</td></tr>`).join('');
  $('#m-criteres').innerHTML = CRITERES.map((c) => `<div class="jauge"><span>${c.nom}</span><span class="barre"><i style="width:${c.poids * 400}%"></i></span><span>${Math.round(c.poids * 100)} %</span></div>`).join('');
  $('#m-cats').innerHTML = CATEGORIES.map((c, i) => {
    const max = CATEGORIES[i + 1]?.min ?? 101;
    const n = actives.filter((f) => f.originalite >= c.min && f.originalite < max).length;
    return `<div><b>${c.nom}</b><span>${c.min} à ${max - 1} · ${n} paires</span><p>${c.texte}</p></div>`;
  }).join('');
  $('#m-roue').innerHTML = roue(null, 180) + '<p>Le cercle des peintres : le rouge fait face au vert, le bleu à l\'orange, le jaune au violet. Les teintes chaudes vont du rouge au jaune-vert, les froides du vert au violet.</p>';
  $('#m-harmonies').innerHTML = HARMONIES.map((x) => `<div><b>${esc(x.nom)}</b>${esc(x.idee)}</div>`).join('');
  $('#m-humeurs').innerHTML = Object.values(HUMEURS).map((x) => `<div><b>${esc(x.nom)}</b>${esc(x.texte.charAt(0).toUpperCase() + x.texte.slice(1))}</div>`).join('');
  $('#m-histo').innerHTML = HISTO.slice().reverse().map((x) => `<tr><td>${dateFr(x.date)}</td><td>${x.total}</td><td>+${x.nouvelles}</td><td>−${x.retirees}</td></tr>`).join('');
}

/* ---------- Navigation entre écrans ---------- */
// sur grand écran : où va le titre (dans la zone calme de la photo) et quel point de la photo garder
const AFFICHE_CADRE = { outfit: ['bas', '55% 52%'], chaussettes: ['bas', '50% 42%', 'blanc'], bibliotheque: ['haut-droite', '50% 60%', 'blanc'], methode: ['haut-droite', '62% 0%'] };
const AFFICHES = {
  outfit: ['Trouve<br>chaussette<br>à ton pied.', 'rouges-croisees', false, () => [`${actives.length} paires · ${nbMarques} marques`, `Mis à jour le ${dateFr(DATA.mise_a_jour)}`, '!Match · Ta tenue du jour']],
  chaussettes: ['Toutes<br>les paires.', 'jambe-rose', true, () => [`Catalogue · ${actives.length} paires`, 'Originalité notée par l\'IA', '!Match · Ose la couleur']],
  bibliotheque: ['Les bonnes<br>choses vont<br>par deux.', 'jambe-rouge', true, () => ['Ta bibliothèque', 'Gardée sur ce téléphone', `!Match · ${favoris.size} paire${favoris.size > 1 ? 's' : ''}`]],
  methode: ['Ton look.<br>Tes chaussettes.', 'cobalt-chaise', true, () => ['Dataset · Cercle d\'Itten', `${actives.length} paires lues par l\'IA`, '!Match · La méthode']],
};
const nbMarques = DATA.sources.filter((s) => s.nombre).length;
let ecranActuel = null;
function router() {
  const hash = location.hash.replace('#', '');
  if (hash.startsWith('tenue=')) {
    const [hh, bb, cc, ee] = hash.slice(6).split('-');
    const ok = (x) => /^[0-9a-f]{6}$/i.test(x || '');
    if (ok(hh) && ok(bb) && ok(cc)) Object.assign(tenue, { haut: `#${hh}`, bas: `#${bb}`, chaussures: `#${cc}`, envie: ENVIES[ee] ? ee : 'equilibree' });
    history.replaceState(null, '', '#outfit');
    montrer('outfit'); majAtelier(); lancer(); history.pushState(null, '', '#resultats');
    return;
  }
  const ecran = hash === 'resultats' ? 'outfit' : (AFFICHES[hash] ? hash : 'outfit');
  montrer(ecran);
  if (ecran === 'outfit') afficherResultats(hash === 'resultats' && propositions.length > 0);
}
function montrer(ecran) {
  if (ecran !== ecranActuel) {
    $$('.ecran').forEach((s) => { s.hidden = s.dataset.ecran !== ecran; });
    $$('.onglets a').forEach((a) => { if (a.dataset.ecran === ecran) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const [titreA, photoA, clair, tagsA] = AFFICHES[ecran], encre = clair ? 'noir' : 'blanc';
    $('.affiche').classList.toggle('clair', clair);
    $('.affiche-logo').src = `assets/logo-${encre}.svg`;
    $('.affiche-signe').src = `assets/chaussette-${AFFICHE_CADRE[ecran][2] || encre}.svg`;
    $('#affiche-titre').innerHTML = titreA;
    $('#affiche-photo').src = PHOTO(photoA); $('#affiche-photo').style.objectPosition = AFFICHE_CADRE[ecran][1];
    $('.affiche').classList.toggle('haut-droite', AFFICHE_CADRE[ecran][0] === 'haut-droite');
    $('#affiche-tags').innerHTML = tagsA().map((l) => l[0] === '!' ? `<span class="m">${esc(l.slice(1))}</span>` : `<span>${esc(l)}</span>`).join('');
    ecranActuel = ecran;
    window.scrollTo(0, 0);
  }
  if (ecran === 'chaussettes' && !$('#grille').children.length) rendreCatalogue();
  if (ecran === 'bibliotheque') rendreBibliotheque();
  if (ecran === 'methode') rendreMethode();
}

/* ---------- Démarrage ---------- */
$('#maj').textContent = `${actives.length} paires · ${dateFr(DATA.mise_a_jour, true)}`;
majCompteur();
initAtelier();
initCatalogue();
window.addEventListener('hashchange', router);
window.addEventListener('popstate', router);
router();
})();
