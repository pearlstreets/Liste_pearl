# Lot « santé et muscu » des recettes du monde (13/12/2026)

Environ 500 recettes du monde pensées pour la forme et la musculation, réparties sur les pays, en plus des
3 497 recettes existantes. Même format et mêmes règles que les autres lots : lire d'abord `CONSIGNES.md`
(format, 13 langues, ingrédients, pièges, interdits). Ce fichier ne dit que ce qui change.

## Fichiers

- `scripts/menus-monde/lots/<iso2>/recettes-sante-<n>.js` (5 recettes au plus par fichier), rien d'autre.
- Chaque recette porte en plus `"sante": "<catégorie>"` (ignoré par le build, sert au contrôle).
- Aucun nouvel ingrédient : seulement les clés de `data/menus/ingredients.json` qui ont une valeur Ciqual
  (pas : gousse-vanille attieke pulpe-palme encre-seiche kashk citron-seche epine-vinette dashi citron-confit
  khlii papaye-verte extrait-pandan fleurs-hibiscus graines-basilic yerba-mate rooibos).

## Catégories (par part, recette pour 4)

| `sante` | Règle | Exemples |
|---|---|---|
| `proteine` | protéines ≥ 30 g et ≤ 750 kcal | plat complet viande ou poisson + féculent + légumes |
| `seche` | protéines ≥ 30 g et ≤ 500 kcal | poisson ou volaille maigre, légumes, peu de féculent et de gras |
| `leger` | ≤ 450 kcal (tag `leger` en plus) | soupe-repas, salade composée, poisson vapeur, bouillon |
| `ptidej-proteine` | course `petit-dejeuner`, protéines ≥ 20 g | œufs, skyr, fromage blanc, flocons d'avoine |
| `vege-proteine` | sans viande ni poisson, protéines ≥ 20 g | tofu, tempeh, lentilles, pois chiches, œufs, paneer, skyr |

Plats AUTHENTIQUES du pays ou version légère d'un classique local, nommée comme telle (« version légère »
seulement si c'est vrai et utile). Jamais un plat déjà présent (même plat sous un autre nom inclus).

## Chiffres

kcal et protéines doivent être celles de la table Ciqual (écart ≤ 25 %, `lib/menus/ficheInfos.js`). Méthode :

```bash
node scripts/menus-monde/nutri-lot.js scripts/menus-monde/lots/<iso2>/recettes-sante-1.js --aligner     # écrit les valeurs Ciqual
node scripts/menus-monde/nutri-lot.js scripts/menus-monde/lots/<iso2>/recettes-sante-1.js --categorie   # contrôle, code 0 attendu
```

Si une catégorie n'est pas tenue après alignement, changer les quantités (plus de protéine maigre, moins
d'huile, de féculent ou de sucre) ou la catégorie, jamais les chiffres à la main. Repères Ciqual pour 100 g :
poulet-filet 110 kcal / 23 g, dinde-escalope 109 / 24, cabillaud 78 / 18, thon-conserve 111 / 27,
crevette 94 / 19, oeuf 140 / 13 (pièce 60 g), skyr 73 / 11, fromage-blanc 77 / 8, tofu 148 / 13,
tempeh 157 / 16, lentilles (sèches) 331 / 25, pois-chiches (cuits) 122 / 7, quinoa (sec) 358 / 13,
flocons-avoine 367 / 13. Pièges : `yaourt-grec` n'a que 3 g de protéines, `fromage-grains` compte 400 kcal ;
huile 1 cs = 15 g = 135 kcal.

## Contrôle final

```bash
node scripts/menus-monde/nutri-lot.js scripts/menus-monde/lots/<iso2> --categorie   # ne lit que les recettes-sante-*.js du dossier
node scripts/menus-gen/build-monde.js --check                                       # zéro erreur sur tes recettes
```
