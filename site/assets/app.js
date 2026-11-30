(function () {
'use strict';
const { PALETTE, recommander, nomCouleur, CRITERES, CATEGORIES, ENVIES } = window.IA;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const img = (src, w = 500) => `${src}?width=${w}`;
const prix = (f) => (f.prix == null ? '' : new Intl.NumberFormat('fr-FR', { style: 'currency', currency: f.devise || 'EUR' }).format(f.prix));
const dateFr = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/* ---------- Favoris (la « bibliothèque ») ---------- */
const CLE = 'datachaussettes-favoris';
let favoris = new Set();
try { favoris = new Set(JSON.parse(localStorage.getItem(CLE) || '[]')); } catch {}
function basculerFavori(id) {
  favoris.has(id) ? favoris.delete(id) : favoris.add(id);
  try { localStorage.setItem(CLE, JSON.stringify([...favoris])); } catch {}
  $$(`.coeur[data-id="${CSS.escape(id)}"]`).forEach((b) => b.setAttribute('aria-pressed', favoris.has(id)));
  majCompteur();
  document.dispatchEvent(new CustomEvent('favoris'));
}
function majCompteur() { const c = $('#compteur-fav'); if (c) c.textContent = favoris.size; }

const COEUR = '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.5-9.2C1 8.3 3.2 4.5 7 4.5c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.8 0 6 3.8 4.5 7.3C19.5 16.4 12 21 12 21z"/></svg>';

/* ---------- Carte ---------- */
function carte(f, { rang, regle, pourquoi } = {}) {
  const el = h(`
    <article class="carte ${f.disponible ? '' : 'retiree'}">
      <div class="photo" role="button" tabindex="0" aria-label="Voir la fiche de ${esc(f.nom)}">
        <img loading="lazy" src="${img(f.image, 400)}" alt="${esc(f.nom)}, ${esc(f.marque)}">
        ${rang ? `<span class="rang">${String(rang).padStart(2, '0')}</span>` : ''}
      </div>
      <button class="coeur" data-id="${esc(f.id)}" aria-pressed="${favoris.has(f.id)}" aria-label="Enregistrer dans ma bibliothèque">${COEUR}</button>
      ${regle ? `<div class="regle">${esc(regle)}</div><p class="pourquoi">${esc(pourquoi)}</p>` : ''}
      <div class="meta"><span><span class="nom">${esc(f.nom)}</span><br><span class="marque">${esc(f.marque)}</span></span><span>${prix(f)}</span></div>
      ${f.originalite != null ? `<div class="jauge"><span class="badge ${esc(f.categorie)}">${esc(f.categorie)}</span><span class="barre"><i style="width:${f.originalite}%"></i></span><span>${f.originalite}</span></div>` : '<div class="jauge">Plus en vente</div>'}
      <div class="liens"><button class="voir">Voir la fiche</button>${f.disponible ? `<a href="${esc(f.lien)}" target="_blank" rel="noopener">Chez ${esc(f.marque)} ↗</a>` : ''}</div>
    </article>`);
  const ouvrir = () => ouvrirFiche(f, pourquoi && { regle, pourquoi });
  $('.photo', el).addEventListener('click', ouvrir);
  $('.photo', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') ouvrir(); });
  $('.voir', el).addEventListener('click', ouvrir);
  $('.coeur', el).addEventListener('click', () => basculerFavori(f.id));
  return el;
}

/* ---------- Fiche produit ---------- */
function ouvrirFiche(f, reco) {
  let d = $('dialog.fiche');
  if (!d) {
    d = h('<dialog class="fiche"><button class="fermer" aria-label="Fermer">×</button><div class="contenu"></div></dialog>');
    document.body.append(d);
    $('.fermer', d).addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  }
  const a = f.analyse;
  const crit = f.criteres || {};
  $('.contenu', d).innerHTML = `
    <div class="fiche-corps">
      <div class="photo"><img src="${img(f.image, 900)}" alt="${esc(f.nom)}"></div>
      <div class="infos">
        <div class="mono">${esc(f.marque)} · ${esc(f.pays)}</div>
        <h2 class="titre">${esc(f.nom)}</h2>
        ${reco ? `<p><span class="mono" style="color:var(--rouge)">${esc(reco.regle)}</span><br>${esc(reco.pourquoi)}</p>` : ''}
        ${f.originalite != null ? `<div class="note-grande"><b>${f.originalite}</b><div><span class="badge ${esc(f.categorie)}">${esc(f.categorie)}</span><br><small>${f.originalite >= 100 ? 'La paire la plus originale du dataset.' : f.originalite <= 0 ? 'La paire la plus classique du dataset.' : `Plus originale que ${f.originalite} % des paires du dataset.`}</small></div></div>` : ''}
        <div>
          <div class="mono" style="margin-bottom:6px">Couleurs lues par l'IA</div>
          <div class="palette-fiche">${a.palette.map((p) => `<span title="${nomCouleur(p.hex)} · ${Math.round(p.part * 100)} %" style="background:${p.hex};flex:${p.part}"></span>`).join('')}</div>
          <div class="mono" style="margin-top:6px;color:var(--gris)">${a.palette.map((p) => `${nomCouleur(p.hex)} ${Math.round(p.part * 100)} %`).join(' · ')}</div>
        </div>
        <div class="criteres">${CRITERES.map((c) => `<div class="jauge"><span>${c.nom}</span><span class="barre"><i style="width:${Math.round((crit[c.cle] || 0) * 100)}%"></i></span></div>`).join('')}</div>
        <dl class="tableau">
          <dt>Prix</dt><dd>${prix(f) || '—'}</dd>
          <dt>Matière</dt><dd>${esc(f.matiere)}</dd>
          <dt>Hauteur</dt><dd>${esc(f.hauteur)}</dd>
          <dt>Motif</dt><dd>${esc(f.motif || 'uni ou discret')}</dd>
          <dt>Dans le dataset depuis</dt><dd>${dateFr(f.premiere_apparition)}</dd>
          <dt>Vérifiée le</dt><dd>${dateFr(f.derniere_verification)}</dd>
        </dl>
        ${f.description ? `<p style="font-size:13px;color:var(--gris)">${esc(f.description)}…</p>` : ''}
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          ${f.disponible ? `<a class="bouton" href="${esc(f.lien)}" target="_blank" rel="noopener">Voir chez ${esc(f.marque)} ↗</a>` : '<span class="mono">Cette paire n\'est plus en vente.</span>'}
          <button class="bouton clair coeur-fiche">${favoris.has(f.id) ? 'Retirer de ma bibliothèque' : 'Ajouter à ma bibliothèque'}</button>
        </div>
      </div>
    </div>`;
  $('.coeur-fiche', d).addEventListener('click', (e) => {
    basculerFavori(f.id);
    e.target.textContent = favoris.has(f.id) ? 'Retirer de ma bibliothèque' : 'Ajouter à ma bibliothèque';
  });
  d.showModal();
}

/* ---------- Données ---------- */
async function charger() {
  if (window.DATACHAUSSETTES) return window.DATACHAUSSETTES;
  throw new Error('dataset absent');
}

/* ---------- Page : Décris ton outfit ---------- */
function silhouette(t) {
  return `<svg viewBox="0 0 200 400" role="img" aria-label="Aperçu de la tenue">
    <rect x="58" y="20" width="84" height="130" rx="6" fill="${t.haut}" stroke="#181b19" stroke-width="1.5"/>
    <rect x="30" y="26" width="30" height="110" rx="6" fill="${t.haut}" stroke="#181b19" stroke-width="1.5"/>
    <rect x="140" y="26" width="30" height="110" rx="6" fill="${t.haut}" stroke="#181b19" stroke-width="1.5"/>
    <path d="M60 148 H140 L136 330 H104 L100 190 L96 330 H64 Z" fill="${t.bas}" stroke="#181b19" stroke-width="1.5"/>
    <rect x="66" y="330" width="28" height="26" fill="${t.chaussette || '#ffffff'}" stroke="#181b19" stroke-width="1.5"/>
    <rect x="106" y="330" width="28" height="26" fill="${t.chaussette || '#ffffff'}" stroke="#181b19" stroke-width="1.5"/>
    <path d="M62 356 H96 V372 H52 Q52 356 62 356Z" fill="${t.chaussures}" stroke="#181b19" stroke-width="1.5"/>
    <path d="M104 356 H138 Q148 356 148 372 H104Z" fill="${t.chaussures}" stroke="#181b19" stroke-width="1.5"/>
    ${t.chaussette ? '' : '<text x="100" y="348" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="16" fill="#181b19">?</text>'}
  </svg>`;
}

async function pageOutfit(data) {
  const fiches = data.chaussettes.filter((f) => f.disponible);
  $('#stat-total').textContent = fiches.length;
  $('#stat-marques').textContent = data.sources.filter((s) => s.nombre).length;
  $('#stat-maj').textContent = new Date(data.mise_a_jour).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

  const tenue = { haut: '#e6dcc6', bas: '#1b2547', chaussures: '#16171a', envie: 'equilibree', motifs: false, hauteur: '', budget: 0 };
  const majApercu = () => {
    $('#apercu').innerHTML = silhouette(tenue);
    $('#legende').textContent = `Haut ${nomCouleur(tenue.haut)}, bas ${nomCouleur(tenue.bas)}, chaussures ${nomCouleur(tenue.chaussures)}.`;
  };

  for (const partie of ['haut', 'bas', 'chaussures']) {
    const zone = $(`#nuancier-${partie}`);
    for (const p of PALETTE) {
      const b = h(`<button class="pastille" style="background:${p.hex}" aria-label="${p.nom}" aria-pressed="${p.hex === tenue[partie]}"><span class="nom">${p.nom}</span></button>`);
      b.addEventListener('click', () => {
        tenue[partie] = p.hex;
        $$('.pastille', zone).forEach((x) => x.setAttribute('aria-pressed', x === b));
        majApercu();
        if (dejaLance) lancer(false);
      });
      zone.append(b);
    }
  }
  $$('#envie button').forEach((b) => b.addEventListener('click', () => {
    tenue.envie = b.dataset.envie;
    $$('#envie button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    if (dejaLance) lancer(false);
  }));
  $('#motifs').addEventListener('change', (e) => { tenue.motifs = e.target.checked; if (dejaLance) lancer(false); });
  $('#hauteur').addEventListener('change', (e) => { tenue.hauteur = e.target.value; if (dejaLance) lancer(false); });
  $('#budget').addEventListener('input', (e) => {
    tenue.budget = Number(e.target.value) >= 60 ? 0 : Number(e.target.value);
    $('#budget-val').textContent = tenue.budget ? `${tenue.budget} € max` : 'Sans limite';
  });
  $('#budget').addEventListener('change', () => { if (dejaLance) lancer(false); });

  let dejaLance = false;
  function lancer(defiler = true) {
    dejaLance = true;
    const propositions = recommander(fiches, tenue, 6);
    tenue.chaussette = propositions[0]?.fiche.analyse.palette[0].hex;
    majApercu();
    const grille = $('#propositions');
    grille.innerHTML = '';
    if (!propositions.length) grille.append(h('<p class="vide">Aucune paire ne correspond à ces critères. Essaie d\'élargir le budget ou la hauteur.</p>'));
    propositions.forEach((r, i) => grille.append(carte(r.fiche, { rang: i + 1, regle: r.regle, pourquoi: r.pourquoi })));
    $('#resume').textContent = `${ENVIES[tenue.envie].nom} · haut ${nomCouleur(tenue.haut)} · bas ${nomCouleur(tenue.bas)} · chaussures ${nomCouleur(tenue.chaussures)}`;
    $('#resultats').hidden = false;
    if (defiler) $('#resultats').scrollIntoView({ behavior: 'smooth' });
  }
  $('#lancer').addEventListener('click', () => lancer(true));
  majApercu();
}

/* ---------- Page : Chaussettes (catalogue + bibliothèque) ---------- */
function pageCatalogue(data) {
  const toutes = data.chaussettes;
  const marques = [...new Set(toutes.map((f) => f.marque))].sort();
  $('#f-marque').append(...marques.map((m) => h(`<option>${esc(m)}</option>`)));
  $('#f-couleur').append(...PALETTE.map((p) => h(`<option value="${p.nom}">${p.nom}</option>`)));
  $('#f-categorie').append(...CATEGORIES.map((c) => h(`<option>${c.nom}</option>`)));
  const params = new URLSearchParams(location.search);
  if (params.get('vue') === 'bibliotheque') $('#f-vue').value = 'bibliotheque';

  const couleurDe = new Map(toutes.map((f) => [f.id, f.analyse.palette.map((p) => nomCouleur(p.hex))]));
  let limite = 48;
  function filtrer() {
    const q = $('#f-texte').value.trim().toLowerCase();
    const m = $('#f-marque').value, c = $('#f-couleur').value, cat = $('#f-categorie').value, ha = $('#f-hauteur').value, vue = $('#f-vue').value, tri = $('#f-tri').value;
    let liste = toutes.filter((f) =>
      (vue === 'bibliotheque' ? favoris.has(f.id) : vue === 'retirees' ? !f.disponible : f.disponible) &&
      (!m || f.marque === m) && (!cat || f.categorie === cat) && (!ha || f.hauteur === ha) &&
      (!c || couleurDe.get(f.id).slice(0, 2).includes(c)) &&
      (!q || `${f.nom} ${f.marque} ${f.matiere} ${f.motif || ''}`.toLowerCase().includes(q)));
    const t = { orig: (a, b) => (b.originalite ?? -1) - (a.originalite ?? -1), classique: (a, b) => (a.originalite ?? 999) - (b.originalite ?? 999),
      prix: (a, b) => (a.prix ?? 1e9) - (b.prix ?? 1e9), recent: (a, b) => b.premiere_apparition.localeCompare(a.premiere_apparition) };
    liste.sort(t[tri]);
    $('#nb').textContent = `${liste.length} paire${liste.length > 1 ? 's' : ''}`;
    const g = $('#grille');
    g.innerHTML = '';
    if (!liste.length) g.append(h(`<p class="vide">${vue === 'bibliotheque' ? 'Ta bibliothèque est vide. Clique sur le cœur d\'une paire pour l\'y ajouter.' : 'Aucune paire ne correspond.'}</p>`));
    liste.slice(0, limite).forEach((f) => g.append(carte(f)));
    $('#plus').hidden = liste.length <= limite;
  }
  $$('.filtres input, .filtres select').forEach((el) => el.addEventListener('input', () => { limite = 48; filtrer(); }));
  $('#plus').addEventListener('click', () => { limite += 48; filtrer(); });
  document.addEventListener('favoris', () => { if ($('#f-vue').value === 'bibliotheque') filtrer(); });
  filtrer();
}

/* ---------- Page : Méthode ---------- */
async function pageMethode(data) {
  const actives = data.chaussettes.filter((f) => f.disponible);
  $('#m-total').textContent = actives.length;
  $('#m-maj').textContent = dateFr(data.mise_a_jour);
  $('#m-sources').innerHTML = data.sources.map((s) => `<tr><td>${esc(s.marque)}</td><td>${esc(s.pays)}</td><td>${s.nombre}</td><td><a href="${esc(s.site)}" target="_blank" rel="noopener">${esc(s.site.replace('https://', ''))} ↗</a></td></tr>`).join('');
  $('#m-criteres').innerHTML = CRITERES.map((c) => `<div class="jauge"><span style="width:220px">${c.nom}</span><span class="barre"><i style="width:${c.poids * 400}%"></i></span><span>${Math.round(c.poids * 100)} %</span></div>`).join('');
  $('#m-cats').innerHTML = CATEGORIES.map((c, i) => {
    const max = CATEGORIES[i + 1]?.min ?? 101;
    const n = actives.filter((f) => f.originalite >= c.min && f.originalite < max).length;
    return `<div><b>${c.nom}</b><span class="mono">${c.min} à ${max - 1} · ${n} paires</span><p style="margin-top:8px;font-size:13px">${c.texte}</p></div>`;
  }).join('');
  try {
    const histo = window.DATACHAUSSETTES_HISTO || [];
    $('#m-histo').innerHTML = histo.slice().reverse().map((x) => `<tr><td>${dateFr(x.date)}</td><td>${x.total}</td><td>+${x.nouvelles}</td><td>−${x.retirees}</td></tr>`).join('');
  } catch {}
}

/* ---------- Démarrage ---------- */
majCompteur();
charger().then((data) => {
  const page = document.body.dataset.page;
  if (page === 'outfit') pageOutfit(data);
  if (page === 'catalogue') pageCatalogue(data);
  if (page === 'methode') pageMethode(data);
}).catch((e) => {
  console.error(e);
  document.querySelector('main')?.prepend(h('<p class="vide" style="padding:24px">Le dataset n\'a pas pu être chargé.</p>'));
});
})();
