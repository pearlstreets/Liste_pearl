# Recettes du monde : consignes pour écrire un lot de pays

Dépôt : `C:\dev\wt-pl-monde` (branche `claude/recettes-monde`). Modèle à imiter : `scripts/menus-monde/lots/sn/` (Sénégal).

## Où écrire (et nulle part ailleurs)

- Uniquement dans `scripts/menus-monde/lots/<code>/` (code pays ISO 2 lettres minuscules, ex. `jp`).
- Ne JAMAIS modifier `data/`, `__tests__/`, `recipes.json`, `ingredients.json`, les i18n, ni les lots des autres pays. Pas de commit, pas de push.
- Fichiers : `recettes-1.js`, `recettes-2.js`… (5 recettes par fichier, `module.exports = [ … ]`), et `ingredients.js` seulement si de nouveaux ingrédients sont indispensables.
- Écrire fichier par fichier (chaque fichier fini est sauvé tout de suite) : si le travail s'arrête, rien n'est perdu et on reprend au fichier suivant.

## Format d'une recette (voir `lots/sn/recettes-1.js`)

`id` (slug minuscules-tirets, unique, distinct de tout id de `data/menus/recipes.json` et des autres lots), `course` (plat | entree | dessert | petit-dejeuner), `timeMin`, `difficulty` 1-3, `kcal`, `protein` (pour 1 part, recette pour 4), `leftoverOk`, `keepDays` (1-14 ; poisson, fruits de mer : ≤ 2 et `freezable: false`), `freezable`, `tags` (seulement saison/usage : enfants, rapide, batch, economique, leger, hiver, printemps, ete, automne, four, sans-cuisson ; les régimes sont calculés automatiquement), `ing` (« clé qté unité, … » ; unités g, ml, u, cs, cc ; cs/cc seulement pour un ingrédient `pantry: true`, sinon l'unité du `pack` de l'ingrédient), `timers` optionnel `{ indexEtape: [secondes, 'feu'|'four'|'repos'] }`, `oven` (°C 100-280) si four, `t` : les 13 langues `fr en de es it pt nl sv ru zh ja ar th`, chacune `[titre, étape1, … étapeN]`, 3 à 6 étapes, MÊME nombre d'étapes dans les 13 langues.

## Règles de contenu

- Plats AUTHENTIQUES et emblématiques du pays (classiques, cuisine du quotidien, street food, desserts, petits-déjeuners), cuisinables en France avec des ingrédients trouvables. Pas de variantes artificielles d'un même plat.
- Vérifier d'abord que le plat n'existe pas déjà : `data/menus/recipes.json` (ids) et `data/menus/i18n/fr.json` (titres), et les autres dossiers de `scripts/menus-monde/lots/`.
- Étapes à l'infinitif, claires, quantités et temps réalistes. Tout ingrédient cité dans les étapes fr (beurre, huile, ail, sel, poivre, sucre, porc…) doit être dans `ing`.
- Traductions naturelles et justes dans les 13 langues (pas de traduction mot à mot ni factice).
- Interdit dans tous les textes : tiret cadratin, tiret demi-cadratin, flèches.
- Pièges (pilote) : « semoule », « couscous », « crème », « beurre » dans les étapes fr changent les régimes calculés ; la moutarde retire sans-gluten ; le lait de coco retire sans-fruits-a-coque. Un titre fr identique à une recette générée (`scripts/menus-gen/registry.json`) est interdit.

## Ingrédients

- Utiliser en priorité les clés de `data/menus/ingredients.json`. Avant d'en créer une, chercher aussi dans `scripts/menus-monde/lots/*/ingredients.js` : si un autre pays l'a déjà créée, la réutiliser telle quelle (ne pas la redéfinir).
- Nouvel ingrédient : `{ fiche: { emoji, aisle, pricePerKgOrL ou pricePerUnit, pack: {qty, unit, label}, pantry, allergens? }, noms: { 13 langues } }` (voir `lots/sn/ingredients.js`). Rayons : fruits-legumes, viandes-poissons, cremerie, epicerie, surgeles, boulangerie, boissons. Déclarer les allergènes (clés de `ALG_KEYS` dans `scripts/menus-gen/regimes.js`). Le moins de nouveaux ingrédients possible (limite globale 512).

## Contrôle avant de rendre

Pour chaque fichier : `node -e "require('./scripts/menus-monde/lots/<code>/recettes-N.js')"` doit passer. À la fin : `node scripts/menus-monde/fusionner-lot.js . scripts/menus-monde/lots/<code>` (SANS `--ecrire`) doit signaler zéro erreur ; corriger jusqu'à zéro. Ne jamais lancer avec `--ecrire`.

CONTRÔLE STRICT OBLIGATOIRE (le vrai build, plus exigeant) : depuis `C:\dev\wt-pl-moteur`, lancer
`node scripts/menus-gen/build-monde.js --check --lots C:/dev/wt-pl-monde/scripts/menus-monde/lots`
et corriger TOUTES les erreurs qui concernent TES recettes et TES ingrédients (ignorer celles des autres pays et les écarts « différent de data/menus/monde », qui n'est pas encore construit). Pièges fréquents : condiment à base de poisson (nuoc-mam, sauce poisson) = poisson (keepDays ≤ 2, freezable false) ; `cs`/`cc` seulement sur un ingrédient `pantry: true` ; tout ingrédient nommé dans les étapes fr (poivre, huile, sucre, sel, eau exceptée) doit être dans `ing`.

## Rapport final (60 mots maximum)

Code pays, nombre de recettes, nouveaux ingrédients créés (clés), résultat du contrôle de fusion (OK ou erreurs restantes).
