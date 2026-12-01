# Datachaussettes, version 2

L'IA qui choisit tes chaussettes selon ta tenue. Elle s'appuie sur un dataset de vraies fiches produits, mis à jour automatiquement chaque semaine.

## Voir le site tout de suite

Ouvre `site/index.html` d'un double-clic. Tout fonctionne hors ligne, sauf les photos des chaussettes et les polices : elles viennent d'internet.

## Ce que contient ce dossier

| Dossier | Contenu |
|---|---|
| `site/` | Le site : **Décris ton outfit** (la recommandation), **Chaussettes** (le catalogue avec les fiches), **Bibliothèque** (les paires enregistrées avec le cœur), **Méthode** (l'histoire, la méthode, les sources, le journal). |
| `site/assets/ia.js` | L'IA : elle lit les fiches produits, analyse les photos, calcule la note d'originalité et fait les recommandations. Le même fichier sert au robot et au site. |
| `collecte/` | Le robot de collecte et la liste des boutiques (`sources.json`). Pour ajouter une marque, il suffit d'ajouter une ligne. |
| `dataset/` | Le dataset au format tableur (`chaussettes.csv`), le journal des mises à jour, et la fiche de présentation pour Kaggle. |
| `kaggle/` | Le notebook Kaggle, déjà exécuté, qui explique le dataset et l'IA avec des graphiques. |
| `.github/workflows/` | L'automatisation : chaque lundi matin, collecte, analyse, mise à jour du dataset, du site et de Kaggle. |

## Comment l'IA fonctionne

1. **Collecte.** Le robot lit le catalogue public de 10 marques (Bonne Maison, Archiduchesse, Royalties, Le Slip Français, Labonal, Corgi, Bresciani, Happy Socks, Stance, Sock It To Me). Happy Socks n’étant pas sur Shopify, le robot lit son plan du site et la fiche produit de chaque page. Il garde uniquement les chaussettes vendues à l'unité, pour adultes, sans licence sportive.
2. **Analyse.** Pour chaque photo, l'IA ignore le fond, isole la chaussette, extrait 1 à 4 couleurs dominantes et mesure le contraste, l'intensité, la complexité du motif et la part de couleurs neutres.
3. **Note d'originalité.** Huit mesures pondérées donnent une note brute, puis un rang de 0 à 100 dans le dataset. Quatre catégories : Classique, Affirmée, Audacieuse, Manifeste.
4. **Recommandation.** À partir du haut, du bas, des chaussures et de l'envie (discrète, équilibrée, audacieuse), l'IA applique cinq règles de mode et propose six paires variées, chacune avec sa raison et le lien vers la boutique.

## Mise en ligne et mise à jour automatique

Le plus simple et gratuit : GitHub. Le dossier y est déposé, GitHub Pages publie le site et GitHub Actions lance le robot chaque lundi.

Pour Kaggle : créer le dataset une première fois avec le contenu de `dataset/` (compte `mathysvals`), importer le notebook, puis ajouter deux secrets dans GitHub (`KAGGLE_USERNAME`, `KAGGLE_KEY`) : Kaggle sera alors mis à jour à chaque collecte.

## Respect des marques

Le robot lit uniquement les catalogues publics, une page à la fois, avec une pause entre chaque requête, et une fois par semaine. Les photos ne sont pas copiées : le site les affiche depuis les serveurs des marques, et chaque fiche renvoie vers la boutique d'origine. Datachaussettes ne vend rien et ne touche aucune commission.
