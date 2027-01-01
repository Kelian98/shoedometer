# CLAUDE.md – Shoedometer

PWA pour suivre la distance parcourue par chaque paire de chaussures de running.
Référence : `docs/PRD.md`. Avancement : `docs/AVANCEMENT.md`.

## Stack (ne pas changer sans l'accord explicite de Kélian)

- HTML + CSS + JavaScript (modules ES), **sans framework, sans étape de compilation,
  sans dépendance npm**.
- Stockage : IndexedDB (photos incluses). Aucun serveur, aucune base en ligne, aucun compte.
- PWA : `manifest.webmanifest` + service worker (installable, hors ligne).
- Hébergement : Netlify, publication du dossier `public/` (voir `netlify.toml`).

## Arborescence

- `public/` : tout ce qui est servi en ligne (HTML, CSS, JS, icônes, manifest, service worker).
- `docs/` : PRD, backlog, avancement. Jamais publié.

## Périmètre

- Rien en dehors de `docs/PRD.md`. Toute idée nouvelle, quelle que soit sa source, va dans
  `docs/BACKLOG.md` (`Idée | Proposée par | Date`) avec un rappel qu'elle est hors cadre.
- Pas de bibliothèque externe sans raison écrite dans le PRD.

## Façon de travailler

1. Plan d'abord : annoncer les fichiers touchés et l'approche avant de coder.
2. Une fonctionnalité = une branche = une pull request.
3. Jamais de commit ni de push direct sur `main`. Kélian teste sur le lien de preview
   Netlify, puis fusionne lui-même.
4. Avant d'ouvrir une PR : tester dans le navigateur (mobile et desktop), aucune erreur
   dans la console.
5. Aucun secret dans le code ni dans la conversation (`.env` est ignoré par Git).
6. Tout nouveau fichier de `public/` doit être ajouté à la liste `ASSETS` de `public/sw.js`
   (sinon il manquera hors ligne).

## Conventions

- Interface en **anglais**. Code, noms de variables et commentaires en anglais.
- Distances stockées en **kilomètres** (nombre décimal) ; conversion en miles à
  l'affichage seulement (1 mi = 1.609344 km), 1 décimale affichée.
- Dates stockées au format ISO `YYYY-MM-DD` ; affichées selon la langue du navigateur.
- Identifiants générés avec `crypto.randomUUID()`.
- Thème clair/sombre via l'attribut `<html data-theme>` (choix System/Light/Dark, `js/theme.js`),
  couleurs en variables CSS :
  accent `#2F5D50` (`#6FAF98` en thème sombre, pour le contraste), fond clair `#F6F4EF`,
  fond sombre `#15181A`, alerte `#E8772E`.
- Mobile d'abord ; cibles tactiles d'au moins 44 px.
- Accessibilité de base : libellés sur les champs, contraste suffisant, `alt` sur les images.
