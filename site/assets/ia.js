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
    lien: p.lien || `https://${source.domaine}/products/${p.handle}`,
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
/* Théorie des couleurs                                                */
/* ------------------------------------------------------------------ */

/* Le cercle chromatique utilisé est celui des peintres et de la mode
 * (rouge, jaune, bleu, d'après Johannes Itten), et non celui des écrans.
 * Sur ce cercle, le rouge s'oppose au vert, le bleu à l'orange, le jaune au violet. */
function teinteEcran([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 0;
  let t;
  if (max === r) t = ((g - b) / d) % 6;
  else if (max === g) t = (b - r) / d + 2;
  else t = (r - g) / d + 4;
  return (t * 60 + 360) % 360;
}
function versCercleDesPeintres(t) {
  // correspondance par morceaux entre le cercle des écrans (RVB) et celui des peintres (RJB)
  const pts = [[0, 0], [60, 120], [120, 180], [240, 240], [300, 300], [360, 360]];
  for (let i = 1; i < pts.length; i++) {
    const [a0, b0] = pts[i - 1], [a1, b1] = pts[i];
    if (t <= a1) return b0 + ((t - a0) / (a1 - a0)) * (b1 - b0);
  }
  return t;
}

/* Lecture complète d'une couleur : place sur le cercle, intensité, clarté, température. */
function lireCouleur(hex) {
  const rgb = hexVersRgb(hex);
  const { s, v } = saturationLuminosite(rgb);
  const L = rgbVersLab(rgb)[0];
  const cercle = versCercleDesPeintres(teinteEcran(rgb));
  const lab = rgbVersLab(rgb);
  const chroma = Math.hypot(lab[1], lab[2]);
  const nom = nomCouleur(hex);
  const neutre = ['noir', 'anthracite', 'gris', 'blanc', 'écru'].includes(nom) || chroma < 14 || v < 0.2;
  const chaude = !neutre && (cercle >= 330 || cercle < 150);
  return { hex, nom, cercle, saturation: s, clarte: L, neutre, chaude, vive: !neutre && s > 0.5 && v > 0.4 };
}
function ecartAngle(a, b) { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
const vers = (d, cible, tolerance) => Math.max(0, 1 - Math.abs(d - cible) / tolerance);

/* Les harmonies (de la plus sage à la plus audacieuse). */
const HARMONIES = [
  { cle: 'prolongement', nom: 'Prolongement', idee: 'La chaussette prolonge la chaussure ou le pantalon : la ligne de la jambe reste continue.' },
  { cle: 'clair_obscur', nom: 'Clair-obscur', idee: 'Une chaussette neutre très claire sur un bas foncé, ou l\'inverse : un contraste graphique, sans couleur.' },
  { cle: 'analogue', nom: 'Camaïeu analogue', idee: 'Deux couleurs voisines sur le cercle chromatique : un accord riche et doux.' },
  { cle: 'rappel', nom: 'Rappel de couleur', idee: 'Le motif de la chaussette reprend une couleur du haut : la tenue se répond de haut en bas.' },
  { cle: 'quantite', nom: 'Point de couleur', idee: 'Sur une tenue neutre, une petite surface de couleur intense suffit à tout éclairer (contraste de quantité).' },
  { cle: 'qualite', nom: 'Contraste de qualité', idee: 'Une couleur saturée face à des tons sourds : l\'œil va droit au détail.' },
  { cle: 'chaud_froid', nom: 'Chaud-froid', idee: 'Une note chaude contre une note froide : la tenue gagne en relief.' },
  { cle: 'adjacentes', nom: 'Complémentaires adjacentes', idee: 'Les deux voisines de la couleur opposée : la force du contraste, en plus nuancé.' },
  { cle: 'triade', nom: 'Triade', idee: 'Deux couleurs à un tiers de tour l\'une de l\'autre : un accord franc et équilibré.' },
  { cle: 'complementaire', nom: 'Complémentaires', idee: 'Deux couleurs opposées sur le cercle : chacune rend l\'autre plus intense. Le contraste le plus fort.' },
];
const NOMS_HARMONIES = Object.fromEntries(HARMONIES.map((x) => [x.cle, x.nom]));

/* L'audace choisie change le poids de chaque harmonie. */
const ENVIES = {
  discrete: { nom: 'Discrète', min: 0, max: 45,
    poids: { prolongement: 1, clair_obscur: 0.95, analogue: 0.9, rappel: 0.85, quantite: 0.5, qualite: 0.55, chaud_froid: 0.45, adjacentes: 0.55, triade: 0.35, complementaire: 0.4 } },
  equilibree: { nom: 'Équilibrée', min: 35, max: 75,
    poids: { prolongement: 0.5, clair_obscur: 0.75, analogue: 0.9, rappel: 0.95, quantite: 0.9, qualite: 0.85, chaud_froid: 0.85, adjacentes: 0.95, triade: 0.75, complementaire: 0.85 } },
  audacieuse: { nom: 'Audacieuse', min: 70, max: 100,
    poids: { prolongement: 0.25, clair_obscur: 0.5, analogue: 0.6, rappel: 0.75, quantite: 0.95, qualite: 0.85, chaud_froid: 0.9, adjacentes: 0.9, triade: 0.95, complementaire: 1 } },
};

/* Psychologie des couleurs : ce que chaque famille évoque. */
const HUMEURS = {
  calme: { nom: 'Calme', texte: 'le calme et la confiance', test: (c) => !c.neutre && c.saturation > 0.3 && c.cercle >= 190 && c.cercle < 265 },
  joyeux: { nom: 'Joyeux', texte: 'l\'optimisme et la bonne humeur', test: (c) => !c.neutre && c.saturation > 0.45 && c.clarte > 55 && c.cercle >= 55 && c.cercle < 140 },
  energique: { nom: 'Énergique', texte: 'l\'énergie et l\'assurance', test: (c) => !c.neutre && (c.cercle >= 340 || c.cercle < 55) && c.saturation > 0.5 && c.clarte > 35 },
  elegant: { nom: 'Élégant', texte: 'la retenue et l\'élégance', test: (c) => (c.neutre && c.clarte < 45) || (!c.neutre && c.clarte < 32) },
  doux: { nom: 'Doux', texte: 'la douceur et la tendresse', test: (c) => !c.neutre && c.clarte > 68 && c.saturation < 0.55 },
  creatif: { nom: 'Créatif', texte: 'l\'imagination et la singularité', test: (c, f) => (!c.neutre && c.saturation > 0.3 && c.cercle >= 265 && c.cercle < 340) || (f && f.analyse.nb_couleurs >= 4 && f.analyse.saturation > 0.35) },
  naturel: { nom: 'Naturel', texte: 'l\'équilibre et l\'authenticité', test: (c) => !c.neutre && ((c.cercle >= 140 && c.cercle < 190) || (c.cercle >= 20 && c.cercle < 80 && c.clarte < 60)) },
};

const le = (nom) => (/^[aeiouyéèêh]/i.test(nom) ? `l'${nom}` : `le ${nom}`);
const au = (nom) => (/^[aeiouyéèêh]/i.test(nom) ? `à l'${nom}` : `au ${nom}`);
const maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const proche = (d, parfait, limite) => (d <= parfait ? 1 : d >= limite ? 0 : 1 - (d - parfait) / (limite - parfait));
const PIECES = { haut: 'ton haut', bas: 'ton bas', chaussures: 'tes chaussures' };

/* Les couleurs d'une chaussette : la principale, et l'accent coloré le plus présent. */
function couleursChaussette(f) {
  const lues = f.analyse.palette.map((p) => ({ ...lireCouleur(p.hex), part: p.part }));
  const principale = lues[0];
  const accent = lues.filter((c) => !c.neutre && c.part >= 0.1).sort((a, b) => b.saturation * b.part - a.saturation * a.part)[0] || null;
  return { lues, principale, accent };
}

/**
 * tenue = { haut, bas, chaussures : '#hex',
 *           envie : 'discrete' | 'equilibree' | 'audacieuse',
 *           humeur : clé de HUMEURS ou vide,
 *           motifs : true si la tenue a déjà des motifs,
 *           hauteur, budget : filtres facultatifs }
 */
function recommander(fiches, tenue, nombre = 6) {
  const envie = ENVIES[tenue.envie] || ENVIES.equilibree;
  const humeur = HUMEURS[tenue.humeur] || null;
  const pieces = ['haut', 'bas', 'chaussures'].map((p) => ({ piece: p, ...lireCouleur(tenue[p]) }));
  const colorees = pieces.filter((p) => !p.neutre);
  // La pièce de référence : la plus colorée de la tenue (souvent le haut).
  const ancre = colorees.sort((a, b) => b.saturation - a.saturation)[0] || null;
  const bas = pieces[1], chaussures = pieces[2], haut = pieces[0];
  const tenueNeutre = !ancre;
  const tenueSourde = colorees.length > 0 && colorees.every((p) => p.saturation < 0.4);

  const candidats = fiches.filter((f) => f.disponible !== false && f.analyse && f.analyse.palette.length &&
    (!tenue.hauteur || f.hauteur === tenue.hauteur) &&
    (!tenue.budget || f.prix == null || f.prix <= tenue.budget));

  const resultats = candidats.map((f) => {
    const { lues, principale, accent } = couleursChaussette(f);
    const unie = !f.motif && f.analyse.complexite < 0.3 && f.analyse.nb_couleurs <= 2;
    const c = accent || principale; // la couleur qui « parle » sur cette chaussette
    const pistes = [];
    const ajouter = (cle, score, pourquoi, avec) => { if (score > 0.05) pistes.push({ cle, score, pourquoi, avec }); };

    // 1. Prolongement : même couleur que les chaussures ou que le bas (classique, discret).
    const dC = ecart(principale.hex, chaussures.hex), dB = ecart(principale.hex, bas.hex);
    if (dC <= dB) ajouter('prolongement', proche(dC, 10, 26) * (unie ? 1 : 0.6), `Dans le ton de tes chaussures : le pied se lit d'un seul bloc, la silhouette s'allonge.`, chaussures);
    else ajouter('prolongement', proche(dB, 10, 26) * (unie ? 1 : 0.6), `Dans le ton de ton bas : la ligne de la jambe continue sans rupture jusqu'à la chaussure.`, bas);

    // 2. Clair-obscur : une chaussette neutre qui tranche en clarté avec le bas.
    if (principale.neutre) {
      const dL = Math.abs(principale.clarte - bas.clarte);
      ajouter('clair_obscur', vers(Math.min(dL, 70), 70, 45) * (unie ? 1 : 0.8),
        `${maj(le(principale.nom))} contre ${le(bas.nom)} de ton bas : un clair-obscur net, presque graphique, sans ajouter de couleur.`, bas);
    }

    if (!c.neutre) {
      if (ancre) {
        const d = ecartAngle(c.cercle, ancre.cercle);
        const quoi = PIECES[ancre.piece];
        // 3. Harmonies du cercle chromatique, mesurées depuis la pièce la plus colorée.
        ajouter('complementaire', vers(d, 180, 28), `${maj(le(c.nom))} et ${le(ancre.nom)} de ${quoi} sont opposés sur le cercle chromatique : chacun rend l'autre plus intense.`, ancre);
        ajouter('adjacentes', d < 165 ? vers(d, 150, 16) : 0, `${maj(le(c.nom))} est voisin de la couleur opposée ${au(ancre.nom)} de ${quoi} : la force du contraste, en plus nuancé.`, ancre);
        ajouter('triade', vers(d, 120, 18), `${maj(le(c.nom))} et ${le(ancre.nom)} de ${quoi} sont à un tiers de tour sur le cercle chromatique : une triade, accord franc et équilibré.`, ancre);
        ajouter('analogue', d >= 18 && d <= 55 ? 1 - Math.abs(d - 35) / 40 : 0, `${maj(le(c.nom))} et ${le(ancre.nom)} de ${quoi} sont voisins sur le cercle chromatique : un camaïeu riche, sans monotonie.`, ancre);
        if (c.chaude !== ancre.chaude && d > 70)
          ajouter('chaud_froid', 0.6 + 0.4 * Math.min(1, c.saturation),
            `Une note ${c.chaude ? 'chaude' : 'froide'}, ${le(c.nom)}, contre ${le(ancre.nom)} ${ancre.chaude ? 'chaud' : 'froid'} de ${quoi} : le contraste chaud-froid donne du relief à la tenue.`, ancre);
        // 4. Rappel : la couleur du haut revient dans le motif (pas en aplat).
        if (!haut.neutre && !unie) {
          const rappel = lues.slice(1).find((x) => !x.neutre && ecart(x.hex, haut.hex) < 22);
          if (rappel && ecart(principale.hex, bas.hex) > 15)
            ajouter('rappel', 0.9, `${maj(le(rappel.nom))} de ton haut revient dans le motif : la tenue se répond de haut en bas, sans rien répéter à l'identique.`, haut);
        }
      }
      // 5. Point de couleur et contraste de qualité : une couleur intense sur une tenue neutre ou sourde.
      if (tenueNeutre && c.vive) ajouter('quantite', 0.75 + 0.25 * c.saturation, `Ta tenue est neutre : une petite surface de ${c.nom} intense suffit à l'éclairer. C'est le contraste de quantité.`, null);
      if (tenueSourde && c.vive) ajouter('qualite', 0.85, `Un ${c.nom} franc face aux tons sourds de ta tenue : l'œil va droit au détail.`, ancre);
    }

    // Ce que l'IA évite : copier le bas en plus clair ou en plus foncé, sauf si on veut rester discret.
    let malus = 1;
    if (tenue.envie !== 'discrete' && !principale.neutre && !bas.neutre && ecartAngle(principale.cercle, bas.cercle) < 15 && unie) malus *= 0.55;
    if (tenue.envie !== 'discrete' && ancre && !c.neutre && ecartAngle(c.cercle, ancre.cercle) < 15 && unie) malus *= 0.7;
    // Équilibre des motifs : un seul motif fort par silhouette.
    if (tenue.motifs && !unie) malus *= 0.6;
    if (!tenue.motifs && !unie && tenue.envie !== 'discrete') malus *= 1.06;

    if (!pistes.length) return null;
    pistes.forEach((p) => { p.total = p.score * envie.poids[p.cle]; });
    pistes.sort((a, b) => b.total - a.total);
    const meilleure = pistes[0];

    const o = f.originalite;
    const accord = o < envie.min ? Math.max(0, 1 - (envie.min - o) / 30) : o > envie.max ? Math.max(0, 1 - (o - envie.max) / 30) : 1;
    let psy = 0, phrasePsy = '';
    if (humeur) {
      const touche = lues.find((x) => x.part >= 0.15 && humeur.test(x, f));
      if (touche) { psy = 1; phrasePsy = ` Et ${le(touche.nom)} évoque ${humeur.texte}.`; }
    }
    const score = humeur
      ? (meilleure.total * 0.5 + accord * 0.25 + psy * 0.25) * malus
      : (meilleure.total * 0.62 + accord * 0.38) * malus;
    return {
      fiche: f, score, harmonie: meilleure.cle, regle: NOMS_HARMONIES[meilleure.cle],
      pourquoi: meilleure.pourquoi + phrasePsy,
      cercle: { chaussette: c.neutre ? null : c.cercle, chaussetteHex: c.hex, tenue: pieces.filter((p) => !p.neutre).map((p) => ({ piece: p.piece, cercle: p.cercle, hex: p.hex })), avec: meilleure.avec ? meilleure.avec.piece : null },
    };
  }).filter(Boolean);

  resultats.sort((a, b) => b.score - a.score);
  // Variété : au plus deux propositions par harmonie et par marque.
  const choisis = [], parRegle = {}, parMarque = {};
  for (const r of resultats) {
    if (choisis.length >= nombre) break;
    if ((parRegle[r.harmonie] || 0) >= 2 || (parMarque[r.fiche.marque] || 0) >= 2) continue;
    choisis.push(r);
    parRegle[r.harmonie] = (parRegle[r.harmonie] || 0) + 1;
    parMarque[r.fiche.marque] = (parMarque[r.fiche.marque] || 0) + 1;
  }
  return choisis.map((r) => ({ ...r, score: Math.min(100, Math.round(r.score * 100)) }));
}

const IA = { PALETTE, hexVersRgb, rgbVersHex, rgbVersLab, ecart, nomCouleur, estNeutre, estUneChaussette, lireFiche, analyserPhoto, CRITERES, scoresCriteres, noteBrute, CATEGORIES, categorie, noterCollection, ENVIES, HUMEURS, HARMONIES, lireCouleur, versCercleDesPeintres, teinteEcran, recommander };
if (typeof module === 'object' && module.exports) module.exports = IA;
else racine.IA = IA;
})(typeof window !== 'undefined' ? window : globalThis);
