/*
 * DATACHAUSSETTES — le cerveau du projet.
 *
 * Ce fichier unique est utilisé à deux endroits :
 *   1. par le robot de collecte (Node), qui l'exécute chaque semaine pour lire
 *      les fiches produits, analyser les photos et calculer la note d'originalité ;
 *   2. par le site (navigateur), qui l'utilise en direct pour recommander des
 *      chaussettes à partir de la tenue décrite par le visiteur.
 *
 * Il ne dépend d'aucune bibliothèque.
 */
(function (racine) {
'use strict';


/* ------------------------------------------------------------------ */
/* Couleurs                                                            */
/* ------------------------------------------------------------------ */

const PALETTE = [
  { nom: 'noir', hex: '#16171a' },
  { nom: 'anthracite', hex: '#3d4045' },
  { nom: 'gris', hex: '#9a9ca0' },
  { nom: 'blanc', hex: '#f4f3ef' },
  { nom: 'écru', hex: '#e6dcc6' },
  { nom: 'beige', hex: '#c8b08a' },
  { nom: 'camel', hex: '#a8743f' },
  { nom: 'marron', hex: '#5c3b26' },
  { nom: 'bordeaux', hex: '#6e1626' },
  { nom: 'rouge', hex: '#d0202b' },
  { nom: 'rose', hex: '#ef9fbd' },
  { nom: 'fuchsia', hex: '#d52f86' },
  { nom: 'orange', hex: '#ec6a1e' },
  { nom: 'jaune', hex: '#f3c623' },
  { nom: 'kaki', hex: '#68663a' },
  { nom: 'vert', hex: '#2f8a4c' },
  { nom: 'vert d\'eau', hex: '#9cd3c0' },
  { nom: 'bleu ciel', hex: '#9cc3e8' },
  { nom: 'bleu', hex: '#2456c9' },
  { nom: 'marine', hex: '#1b2547' },
  { nom: 'violet', hex: '#6b3fa0' },
  { nom: 'lilas', hex: '#bfa6dc' },
];

function hexVersRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgbVersHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

/* Espace Lab : les distances y correspondent à ce que l'œil perçoit. */
function rgbVersLab([r, g, b]) {
  const lin = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const R = lin(r), G = lin(g), B = lin(b);
  let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  let y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  let z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function ecart(hexA, hexB) {
  const a = rgbVersLab(hexVersRgb(hexA));
  const b = rgbVersLab(hexVersRgb(hexB));
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function nomCouleur(hex) {
  let best = PALETTE[0], d = Infinity;
  for (const p of PALETTE) {
    const e = ecart(hex, p.hex);
    if (e < d) { d = e; best = p; }
  }
  return best.nom;
}

function saturationLuminosite([r, g, b]) {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255;
  return { s: max === 0 ? 0 : (max - min) / max, v: max };
}

function estNeutre(hex) {
  const { s, v } = saturationLuminosite(hexVersRgb(hex));
  return s < 0.2 || v < 0.16;
}

/* ------------------------------------------------------------------ */
/* Lecture de la fiche produit (texte)                                 */
/* ------------------------------------------------------------------ */

const EXCLUS = /pyjama|boxer|\bslip\b|cale[çc]on|t-?shirt|tights|collant|underwear|brief|bonnet|[ée]charpe|gift ?card|carte[- ]cadeau|e-gift|beanie|hoodie|sweat|mask|masque|blanket|pull\b|sweater|bag\b|sac\b|tote|gant|glove|legging|pant|short|bra\b|culotte|chausson|slipper/i;
const LOTS = /\bpack\b|\blot\b|coffret|\bbox\b|bundle|\d+\s?(paires|pairs|pack|pk)\b|\bset\b|calendrier|advent|abonnement|subscription|mystery|surprise/i;
const SPORTS = /\b(nfl|nba|mlb|nhl|wnba|mls|ncaa)\b|team'?s? (logo|colou?rs)|game ?day|kickoff/i;
const ENFANTS = /\bkids?\b|enfant|b[ée]b[ée]|baby|toddler|youth|junior/i;
const DUOS = /^(duo|trio|quatuor)\b/i;
const CHAUSSETTE = /chaussette|socquette|mi-bas|\bsocks?\b|\bcrew\b|ankle|no.?show|knee.?high/i;

function estUneChaussette(p, source = {}) {
  const texte = `${p.title} ${p.product_type || ''} ${(p.tags || []).join(' ')}`;
  if (!source.que_des_chaussettes && !CHAUSSETTE.test(texte)) return false;
  if (DUOS.test(p.title) || ENFANTS.test(texte)) return false;
  if (EXCLUS.test(`${p.title} ${p.product_type || ''}`)) return false;
  if (LOTS.test(p.title)) return false;
  if (SPORTS.test(`${texte} ${p.body_html || ''}`)) return false;
  if (!p.images || !p.images.length) return false;
  return true;
}

function texteBrut(html) {
  return (html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&[a-z]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MATIERES = [
  ['cachemire', /cachemire|cashmere/i],
  ['soie', /\bsoie\b|\bsilk\b/i],
  ['mérinos', /m[ée]rinos|merino/i],
  ['laine', /\blaine\b|\bwool\b/i],
  ['lin', /\blin\b|\blinen\b/i],
  ['lurex', /lurex|paillette|glitter|sparkle|m[ée]tallis/i],
  ['bambou', /bambou|bamboo/i],
  ['coton', /coton|cotton/i],
];

const HAUTEURS = [
  ['invisible', /invisible|no.?show|protège|footie/i],
  ['socquette', /socquette|ankle|\blow\b|cheville|sneaker sock/i],
  ['haute', /mi-bas|knee|over.?the.?calf|(?<!mi-)\bhautes?\b|\bhigh\b|\botc\b|cuissarde/i],
  ['courte', /quarter|\bqtr\b|\bcourte/i],
];

const MOTIFS = [
  ['rayures', /ray[ée]|rayure|stripe|marini[èe]re|bayad/i],
  ['carreaux', /carreau|check|plaid|tartan|vichy|gingham|[ée]cossais|pied.de.poule|houndstooth/i],
  ['losanges', /losange|argyle|diamond|jacquard/i],
  ['pois', /\bpois\b|\bdots?\b|polka|spot/i],
  ['fleurs', /fleur|floral|flower|liberty|botanic/i],
  ['illustré', /motif|imprim|print|pattern|graphic|illustr|dessin|fruit|animal|cerise|banane|chat\b|cat\b|dog|chien|heart|c[œo]ur|étoile|star/i],
];

const LOGO = /\blogo\b|monogram|embroidered|brod[ée]/i;

function lireFiche(p, source) {
  const description = texteBrut(p.body_html);
  const tout = `${p.title} ${(p.tags || []).join(' ')} ${p.product_type || ''} ${description}`;
  const trouver = (liste, texte, defaut) => {
    for (const [nom, re] of liste) if (re.test(texte)) return nom;
    return defaut;
  };
  const prix = Math.min(...p.variants.map((v) => parseFloat(v.price)).filter((x) => !isNaN(x)));
  const image = p.images[0].src.split('?')[0];
  return {
    id: `${source.id}-${p.id}`,
    marque: source.marque,
    pays: source.pays,
    nom: p.title.trim(),
    prix: isFinite(prix) ? prix : null,
    devise: source.devise,
    lien: `https://${source.domaine}/products/${p.handle}`,
    image,
    description: description.slice(0, 220),
    matiere: trouver(MATIERES, tout, 'non précisée'),
    hauteur: trouver(HAUTEURS, `${p.title} ${(p.tags || []).join(' ')}`, 'mi-mollet'),
    motif: trouver(MOTIFS, `${p.title} ${(p.tags || []).join(' ')}`, null),
    logo: LOGO.test(`${p.title} ${(p.tags || []).join(' ')}`),
    disponible: p.variants.some((v) => v.available),
    maj_fiche: p.updated_at,
  };
}

/* ------------------------------------------------------------------ */
/* Analyse de la photo                                                 */
/* ------------------------------------------------------------------ */

/**
 * pixels : tableau RGBA (Uint8Array ou Uint8ClampedArray), largeur w, hauteur h.
 * L'image doit être petite (environ 120 px de large) : c'est suffisant et rapide.
 */
function analyserPhoto(pixels, w, h) {
  const px = (x, y) => {
    const i = (y * w + x) * 4;
    return [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
  };

  // 1. Le fond : on regarde la bordure de l'image.
  const bord = [];
  for (let x = 0; x < w; x++) { bord.push(px(x, 0), px(x, h - 1)); }
  for (let y = 0; y < h; y++) { bord.push(px(0, y), px(w - 1, y)); }
  const med = (k) => bord.map((p) => p[k]).sort((a, b) => a - b)[bord.length >> 1];
  const fond = [med(0), med(1), med(2)];
  const distRgb = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const bordUni = bord.filter((p) => p[3] < 20 || distRgb(p, fond) < 30).length / bord.length;
  const fondDetecte = bordUni > 0.6;

  // 2. Le masque : les pixels qui appartiennent à la chaussette.
  const masque = new Uint8Array(w * h);
  const valeurs = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = px(x, y);
      const garde = p[3] > 20 && (!fondDetecte || distRgb(p, fond) > 32);
      if (garde) { masque[y * w + x] = 1; valeurs.push([p[0], p[1], p[2]]); }
    }
  }
  const surface = valeurs.length / (w * h);
  if (valeurs.length < 50) return null;

  // 3. Couleurs dominantes (k-moyennes, 5 groupes).
  const k = 5;
  let centres = [];
  const pas = Math.max(1, Math.floor(valeurs.length / k));
  for (let i = 0; i < k; i++) centres.push([...valeurs[Math.min(valeurs.length - 1, i * pas + (pas >> 1))]]);
  let affect = new Array(valeurs.length).fill(0);
  for (let it = 0; it < 8; it++) {
    for (let i = 0; i < valeurs.length; i++) {
      let best = 0, d = Infinity;
      for (let c = 0; c < k; c++) {
        const e = distRgb(valeurs[i], centres[c]);
        if (e < d) { d = e; best = c; }
      }
      affect[i] = best;
    }
    const sommes = centres.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < valeurs.length; i++) {
      const s = sommes[affect[i]];
      s[0] += valeurs[i][0]; s[1] += valeurs[i][1]; s[2] += valeurs[i][2]; s[3]++;
    }
    centres = centres.map((c, j) => (sommes[j][3] ? [sommes[j][0] / sommes[j][3], sommes[j][1] / sommes[j][3], sommes[j][2] / sommes[j][3]] : c));
  }
  let groupes = centres.map((c, j) => ({ rgb: c, poids: affect.filter((a) => a === j).length / valeurs.length }));
  // fusion des groupes trop proches à l'œil
  groupes.sort((a, b) => b.poids - a.poids);
  const fusion = [];
  for (const g of groupes) {
    if (!g.poids) continue;
    const proche = fusion.find((f) => ecart(rgbVersHex(f.rgb), rgbVersHex(g.rgb)) < 14);
    if (proche) {
      const t = proche.poids + g.poids;
      proche.rgb = proche.rgb.map((v, i) => (v * proche.poids + g.rgb[i] * g.poids) / t);
      proche.poids = t;
    } else fusion.push({ ...g, rgb: [...g.rgb] });
  }
  fusion.sort((a, b) => b.poids - a.poids);
  const dominantes = fusion.filter((g) => g.poids >= 0.08);
  const palette = dominantes.slice(0, 4).map((g) => ({ hex: rgbVersHex(g.rgb), part: Math.round(g.poids * 100) / 100 }));

  // 4. Mesures.
  let contraste = 0;
  for (let i = 0; i < palette.length; i++)
    for (let j = i + 1; j < palette.length; j++) contraste = Math.max(contraste, ecart(palette[i].hex, palette[j].hex));
  let sat = 0, neutres = 0, lum = 0, lum2 = 0;
  for (const v of valeurs) {
    const { s, v: l } = saturationLuminosite(v);
    sat += s;
    if (s < 0.2 || l < 0.16) neutres++;
    const L = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    lum += L; lum2 += L * L;
  }
  sat /= valeurs.length;
  const partNeutre = neutres / valeurs.length;
  const moy = lum / valeurs.length;
  const variation = Math.sqrt(Math.max(0, lum2 / valeurs.length - moy * moy)) / 128;

  // Complexité du motif : part des pixels de la chaussette où la couleur change brusquement.
  let bords = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!masque[i] || !masque[i + 1] || !masque[i + w]) continue;
      n++;
      const a = px(x, y), b = px(x + 1, y), c = px(x, y + 1);
      if (distRgb(a, b) > 45 || distRgb(a, c) > 45) bords++;
    }
  }
  const complexite = n ? bords / n : 0;

  const r2 = (x) => Math.round(x * 100) / 100;
  return {
    palette,
    nb_couleurs: dominantes.length,
    contraste: r2(Math.min(1, contraste / 100)),
    saturation: r2(sat),
    part_neutre: r2(partNeutre),
    complexite: r2(Math.min(1, complexite / 0.3)),
    variation: r2(Math.min(1, variation)),
    surface: r2(surface),
    fond_detecte: fondDetecte,
  };
}

/* ------------------------------------------------------------------ */
/* Note d'originalité                                                  */
/* ------------------------------------------------------------------ */

/* Les 12 critères de la présentation d'origine, regroupés en 8 mesures.
 * Le fond est ignoré (critère 10) et la taille de la chaussette dans l'image
 * (critère 9) ne compte pas : seuls les pixels de la chaussette sont lus. */
const CRITERES = [
  { cle: 'couleurs', nom: 'Nombre de couleurs', poids: 0.17 },
  { cle: 'contraste', nom: 'Contraste entre les couleurs', poids: 0.14 },
  { cle: 'saturation', nom: 'Intensité des couleurs', poids: 0.14 },
  { cle: 'motif', nom: 'Complexité du motif', poids: 0.2 },
  { cle: 'non_neutre', nom: 'Couleurs non neutres', poids: 0.13 },
  { cle: 'variation', nom: 'Variation interne', poids: 0.07 },
  { cle: 'hauteur', nom: 'Hauteur', poids: 0.07 },
  { cle: 'singularite', nom: 'Matière et détails', poids: 0.08 },
];

function scoresCriteres(fiche) {
  const a = fiche.analyse;
  const hauteur = { invisible: 0, socquette: 0.2, courte: 0.35, 'mi-mollet': 0.5, haute: 1 }[fiche.hauteur] ?? 0.5;
  const singularite = Math.min(1,
    (fiche.motif ? 0.45 : 0) +
    (['lurex', 'soie', 'cachemire'].includes(fiche.matiere) ? 0.45 : 0) +
    (fiche.logo ? 0.1 : 0));
  return {
    couleurs: Math.min(1, (a.nb_couleurs - 1) / 3),
    contraste: a.contraste,
    saturation: Math.min(1, a.saturation / 0.75),
    motif: a.complexite,
    non_neutre: 1 - a.part_neutre,
    variation: a.variation,
    hauteur,
    singularite,
  };
}

function noteBrute(fiche) {
  const s = scoresCriteres(fiche);
  return CRITERES.reduce((t, c) => t + c.poids * s[c.cle], 0);
}

const CATEGORIES = [
  { nom: 'Classique', min: 0, texte: 'Une valeur sûre, qui se fond dans la tenue.' },
  { nom: 'Affirmée', min: 40, texte: 'Un détail qui se remarque sans voler la vedette.' },
  { nom: 'Audacieuse', min: 70, texte: 'La chaussette devient un sujet de conversation.' },
  { nom: 'Manifeste', min: 90, texte: 'La pièce maîtresse de la silhouette.' },
];

function categorie(note) {
  let c = CATEGORIES[0];
  for (const x of CATEGORIES) if (note >= x.min) c = x;
  return c.nom;
}

/* La note finale est un rang : « plus originale que X % des chaussettes du
 * dataset ». Elle se recalcule à chaque mise à jour. */
function noterCollection(fiches) {
  const brutes = fiches.map((f) => ({ f, b: noteBrute(f) })).sort((x, y) => x.b - y.b);
  const n = brutes.length;
  brutes.forEach(({ f, b }, i) => {
    f.note_brute = Math.round(b * 1000) / 1000;
    f.originalite = n > 1 ? Math.round((i / (n - 1)) * 100) : 50;
    f.categorie = categorie(f.originalite);
  });
  return fiches;
}

/* ------------------------------------------------------------------ */
/* Recommandation à partir d'une tenue                                 */
/* ------------------------------------------------------------------ */

const ENVIES = {
  discrete: { nom: 'Discrète', min: 0, max: 45 },
  equilibree: { nom: 'Équilibrée', min: 35, max: 75 },
  audacieuse: { nom: 'Audacieuse', min: 70, max: 100 },
};

const le = (nom) => (/^[aeiouyéèêh]/i.test(nom) ? `l'${nom}` : `le ${nom}`);
const maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const proche = (d, parfait, limite) => (d <= parfait ? 1 : d >= limite ? 0 : 1 - (d - parfait) / (limite - parfait));

/**
 * tenue = { haut: '#hex', bas: '#hex', chaussures: '#hex',
 *           envie: 'discrete' | 'equilibree' | 'audacieuse',
 *           motifs: true si la tenue a déjà des motifs,
 *           hauteur: optionnel, budget: optionnel (nombre) }
 */
function recommander(fiches, tenue, nombre = 6) {
  const envie = ENVIES[tenue.envie] || ENVIES.equilibree;
  const nh = nomCouleur(tenue.haut), nb = nomCouleur(tenue.bas), nc = nomCouleur(tenue.chaussures);
  const tenueMono = ecart(tenue.haut, tenue.bas) < 25;

  const candidats = fiches.filter((f) => f.disponible !== false && f.analyse && f.analyse.palette.length &&
    (!tenue.hauteur || f.hauteur === tenue.hauteur) &&
    (!tenue.budget || f.prix == null || f.prix <= tenue.budget));

  const resultats = candidats.map((f) => {
    const principale = f.analyse.palette[0].hex;
    const couleurs = f.analyse.palette.map((p) => p.hex);
    const plusProche = (hex) => Math.min(...couleurs.map((c) => ecart(c, hex)));
    const unie = !f.motif && f.analyse.complexite < 0.3 && f.analyse.nb_couleurs <= 2;
    const nf = nomCouleur(principale);
    const regles = [];

    // 1. Ton sur ton : la chaussette prolonge le pantalon.
    regles.push({ regle: 'Ton sur ton', score: proche(ecart(principale, tenue.bas), 10, 32) * (unie ? 1 : 0.6),
      pourquoi: `${maj(le(nf))} prolonge ${le(nb)} de ton bas : la jambe s'allonge.` });

    // 2. Monochrome : toute la silhouette dans une même famille.
    if (tenueMono) regles.push({ regle: 'Monochrome', score: proche(ecart(principale, tenue.haut), 12, 35) * proche(ecart(principale, tenue.bas), 12, 35),
      pourquoi: `Tout en ${nh}, des épaules aux chevilles : une silhouette d'un seul trait.` });

    // 3. Couleurs pop : un accent vif, en écho au haut ou en contraste avec le bas.
    const vives = couleurs.filter((c) => !estNeutre(c));
    if (vives.length && f.analyse.saturation > 0.3) {
      let echo = 0, couleurEcho = null;
      if (!estNeutre(tenue.haut)) for (const c of vives) {
        const e = proche(ecart(c, tenue.haut), 12, 35);
        if (e > echo) { echo = e; couleurEcho = c; }
      }
      const contraste = !estNeutre(principale) ? proche(100 - ecart(principale, tenue.bas), 50, 85) * 0.85 : 0;
      if (echo || contraste) regles.push({ regle: 'Couleurs pop', score: Math.max(echo, contraste),
        pourquoi: echo >= contraste
          ? `${maj(le(nomCouleur(couleurEcho)))} de ton haut revient à la cheville : un écho qui tient la tenue.`
          : `Un éclat de ${nf} contre ${le(nb)} de ton bas : le détail qu'on remarque.` });
    }

    // 4. Match chaussures : la chaussette prolonge la chaussure.
    regles.push({ regle: 'Match chaussures', score: proche(plusProche(tenue.chaussures), 10, 30),
      pourquoi: `${maj(le(nc))} répond à celui de tes chaussures : le pied se lit d'un seul bloc.` });

    // 5. Motifs équilibrés : un seul motif fort par silhouette.
    if (!tenue.motifs && !unie) regles.push({ regle: 'Motifs équilibrés',
      score: 0.55 + 0.45 * proche(plusProche(tenue.bas), 15, 45),
      pourquoi: `Ta tenue est unie : ${f.motif ? `des ${f.motif === 'illustré' ? 'motifs illustrés' : f.motif} à la cheville apportent` : 'un jeu de couleurs à la cheville apporte'} du rythme sans surcharger.` });
    if (tenue.motifs && unie) regles.push({ regle: 'Motifs équilibrés',
      score: 0.5 + 0.5 * proche(plusProche(tenue.bas), 15, 45),
      pourquoi: 'Ta tenue a déjà des motifs : une chaussette unie laisse respirer la silhouette.' });
    if (tenue.motifs && !unie) regles.forEach((r) => { r.score *= 0.6; });

    regles.sort((a, b) => b.score - a.score);
    const meilleure = regles[0];
    const o = f.originalite;
    const accord = o < envie.min ? Math.max(0, 1 - (envie.min - o) / 30) : o > envie.max ? Math.max(0, 1 - (o - envie.max) / 30) : 1;
    const score = meilleure.score * 0.62 + accord * 0.38;
    return { fiche: f, score, regle: meilleure.regle, pourquoi: meilleure.pourquoi };
  });

  resultats.sort((a, b) => b.score - a.score);
  // Variété : pas plus de 2 propositions par règle ni par marque.
  const choisis = [], parRegle = {}, parMarque = {};
  for (const r of resultats) {
    if (choisis.length >= nombre) break;
    if ((parRegle[r.regle] || 0) >= 2 || (parMarque[r.fiche.marque] || 0) >= 2) continue;
    choisis.push(r);
    parRegle[r.regle] = (parRegle[r.regle] || 0) + 1;
    parMarque[r.fiche.marque] = (parMarque[r.fiche.marque] || 0) + 1;
  }
  return choisis.map((r) => ({ ...r, score: Math.round(r.score * 100) }));
}

const IA = { PALETTE, hexVersRgb, rgbVersHex, rgbVersLab, ecart, nomCouleur, estNeutre, estUneChaussette, lireFiche, analyserPhoto, CRITERES, scoresCriteres, noteBrute, CATEGORIES, categorie, noterCollection, ENVIES, recommander };
if (typeof module === 'object' && module.exports) module.exports = IA;
else racine.IA = IA;
})(typeof window !== 'undefined' ? window : globalThis);
