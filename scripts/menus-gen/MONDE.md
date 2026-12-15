# Segment monde du catalogue des menus

Recettes du monde écrites à la main (lots par pays, `scripts/menus-monde/lots/<pays>/`), ajoutées au catalogue sans alourdir l'application : seules les colonnes, les lignes d'ingrédients, les minuteurs et les titres fr et en sont embarqués ; les titres des 11 autres langues et toutes les étapes sont sur le CDN.

## Construire

```bash
node scripts/menus-gen/build-monde.js --check                  # valide, n'écrit rien
node scripts/menus-gen/build-monde.js --integrer-ingredients   # ajoute d'abord les ingrédients absents (fiches + 13 langues)
node scripts/menus-gen/build-monde.js                          # écrit data/menus/monde et build/monde-cdn/<HASH>
# jeu de test (écrit data/menus/monde-fixture) ; ajouter --check pour valider sans rien écrire
node scripts/menus-gen/build-monde.js --fixture --lots scripts/menus-gen/monde/fixture-lots --sortie data/menus/monde-fixture --cdn data/menus/monde-fixture/cdn --registre scripts/menus-gen/monde/fixture-registry.json
```

`--fixture` seul ne change pas les dossiers : sans `--lots`, `--sortie`, `--cdn` et `--registre`, la commande lit les vrais lots et écrit le vrai catalogue (`data/menus/monde`, `build/monde-cdn`, `registry.json`).

L'écriture du segment relance `scripts/menus-gen/build-groupes.js` : groupes de l'écran Découvrir (petit-déjeuner, soupes, desserts, boissons...) dans `data/menus/groupes.js`, un caractère par case, règles dans `scripts/menus-gen/groupes.js`. À relancer aussi après `build-menus.js`. La course `boisson` (lots `recettes-boisson-*.js`) va dans le groupe Boissons et n'est jamais un plat de la semaine.

`data/menus/monde/` doit toujours exister (au moins `meta.js` et `loaders.js`, même avec 0 recette) : Metro résout les `require` statiques de `lib/menus/genSource.js`.

Limites contrôlées : chaque fichier embarqué ≤ 350 Ko, le dossier ≤ 2 Mo (`__tests__/menus-monde-poids.test.js`).

## Format embarqué (`data/menus/monde/`)

- `meta.js` : `N`, `HASH` (12 hex, empreinte des textes du CDN), `SHARD` (= celui de gen), `TRANCHE` (256), `LINE_W`, `ING_BITS`, `PAIR_BITS`, `TIMER_W` (3), `FIELDS` (ceux de gen + `pays`, `oven`), `ING_KEYS` (ceux de gen en préfixe), `PAIRS`, `PAYS`, `PAYS_NOMS`, `LANGS`, `LANGS_EMB` (fr, en).
- `hdr-<k>.js` : colonnes du bloc k (2048 cases au plus). `flags & 4` = case retirée.
- `lines-<k>.js` : lignes d'ingrédients (`ing | couple << ING_BITS | facultatif << (ING_BITS + PAIR_BITS)`).
- `minuteurs-<k>.js` : un minuteur par étape, `genre * 65536 + secondes` (genre 1 four, 2 feu, 3 repos).
- `titres-fr-<k>.js`, `titres-en-<k>.js` : un titre par case.

## Chargement dans l'application

- `lib/menus/catalog.js` : les cases du monde suivent le segment généré à partir de `MONDE_BASE = ceil(Ngen / SHARD) * SHARD` (cases de remplissage retirées). Identifiant `w-<n en base 36>` = case `MONDE_BASE + n` : il ne change pas si gen grossit. Segment absent ou incohérent : ignoré (`core.mondeReason`), le segment généré reste intact. Recette construite avec `origin: 'monde'` et `pays`.
- `lib/menus/packs.js` : titres fr et en embarqués, autres langues depuis la mémoire de `mondePacks` ; repli langue, puis anglais, puis français.
- `lib/menus/mondePacks.js` : `<CDN>/uploads/list-menus/monde/<HASH>/<langue>/titres.txt` (en-tête `HASH;N`) et `etapes-<j>.txt` (en-tête `HASH;N;j`, cases `j*256` et suivantes, étapes séparées par une tabulation). Cache disque `documentDirectory/menus-monde/<HASH>/`, anciens HASH effacés. Titres de la langue préchargés au démarrage (`preloadMenusData`), étapes des recettes `w-` du plan préchargées (`MenusContext`).
- `components/menus/useRecipeSteps.js` : sans réseau ni cache, message `menus.recipe.stepsOffline` et bouton `menus.common.retry` (RecipeScreen, CookMode, KitchenMode).
- `lib/menus/photoManifest.js` : bitset `monde` facultatif (+ `mondeN`), sinon liste `recettes` (5 000 au plus).

## Mettre en ligne (S3, servi par le CDN)

L'application ne lit que le HASH de `data/menus/monde/meta.js` : envoyer les textes AVANT de publier l'application (ou l'OTA) qui embarque ce HASH.

```bash
bash scripts/menus-gen/envoyer-monde.sh
```

Le script copie `scripts/menus-gen/s3_monde.py` et `build/monde-cdn/<HASH>/` sur `pearl-prod` (tar via ssh, dans `~/list-menus-monde/`), lance l'envoi dans le venv Django (identifiants S3 des réglages Django, même façon que `~/list-menus-photos/s3_envoi.py` ; jamais par-dessus un objet existant, `Cache-Control: immutable`), puis vérifie chaque fichier :

```bash
node scripts/menus-gen/publier-monde.js --verifier   # HEAD sur chaque fichier du HASH, code 1 s'il en manque
```

## Valeurs nutritionnelles : portions réelles et part mangée

Le tableau de la fiche (`nutritionOf`, `lib/menus/ficheInfos.js`) n'apparaît que si les kcal recalculées par ingrédients restent à 25 % ou moins de celles de la recette. Ce seuil ne se relève pas. `data/menus/nutrition-portions.json`, clé = id de la recette (`w-…` pour le monde, avec `recette: "pays/id"`), dit ce que les quantités ne disent pas :

- `portions` et `portion` : nombre réel de portions de la recette entière (12 pains au chocolat, 14 cuillères de mayonnaise), quand ce n'est pas 4. `servings` reste à 4 : quantités, courses, coût et nombre de personnes ne changent pas ;
- `consomme` : part mangée ou bue d'un ingrédient filtré, pressé, égoutté ou d'un bain de friture, de 0 à 1 ; ou un objet `{ kcal, lipides, glucides, proteines, fibres, sel }` quand les nutriments ne partent pas ensemble (petit-lait, jaune d'œuf seul, jus sans fibres) ;
- `tolerance` : écart admis en kcal (5 au plus), boissons de 20 kcal au plus, à cause de l'arrondi à la dizaine ;
- `raison`, obligatoire : d'où viennent le nombre et la part ; `estimation: true`.

Ne jamais choisir un nombre de portions ou une part pour retomber sur les kcal annoncées : fixer d'abord la portion et la part d'après la recette, puis corriger les kcal de la recette à la source si elles sont fausses. Contrôle : `__tests__/menus-nutrition-portions.test.js`.
