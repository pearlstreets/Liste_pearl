# Recettes du monde : avancement

Objectif du user (29/11/2026) : plus de 2 000 recettes, plus de 100 pays, « plus c'est mieux », sans alourdir ni faire planter l'app.
Enchaînement : lots par pays → fusion → validateur + tests → commit, PR, merge → OTA Pearl List (par tag, jamais depuis main, sonder la base servie) → photos 768 en 1 étape sur le PC (`C:\dev\pearl-list-photos`) → envoi.
Ingrédients nouveaux autorisés par le user (reconstruction gen : ids g- et registry.json doivent rester identiques).
Format léger : « segment monde » (index + titres fr/en embarqués, autres textes sur le CDN), construit par un agent dans `C:\dev\wt-pl-moteur` (branche `claude/recettes-monde-moteur`), build `scripts/menus-gen/build-monde.js` qui lit directement les lots. Le Sénégal reste dans recipes.json.

Consignes d'écriture : `CONSIGNES.md`. Contrôle : `node scripts/menus-monde/fusionner-lot.js . scripts/menus-monde/lots/<code>` (sans `--ecrire`).

## Lots

| Code | Pays | Recettes visées | État |
|---|---|---|---|
| sn | Sénégal | 23 | écrit, contrôle KO (ECHEC : 25 erreur(s)) |
| jp | Japon | 72 | écrit, contrôle OK |
| cn | Chine | 71 | écrit, contrôle OK |
| it | Italie | 72 | écrit, contrôle OK |
| mx | Mexique | 70 | écrit, contrôle OK |
| in | Inde | 78 | écrit, contrôle OK |
| th | Thaïlande | 54 | écrit, contrôle OK |
| kr | Corée du Sud | 39 | écrit, contrôle OK |
| vn | Vietnam | 41 | écrit, contrôle OK |
| ci | Côte d'Ivoire | 28 | écrit, contrôle OK |

| cm | cm | 29 | écrit, contrôle OK |
| es | es | 42 | écrit, contrôle OK |
| pt | pt | 35 | écrit, contrôle OK |
| ma | ma | 40 | écrit, contrôle OK |
| lb | lb | 39 | écrit, contrôle OK |
| tr | tr | 43 | écrit, contrôle OK |
| gr | gr | 38 | écrit, contrôle OK |
| br | br | 36 | écrit, contrôle OK |
| pe | pe | 31 | écrit, contrôle OK |
| id | id | 34 | écrit, contrôle OK |
| my | my | 28 | écrit, contrôle OK |
| us | us | 53 | écrit, contrôle OK |
| ca | ca | 21 | écrit, contrôle OK |
| et | et | 26 | écrit, contrôle OK |
| ng | ng | 31 | écrit, contrôle OK |
| dz | dz | 35 | écrit, contrôle OK |
| tn | tn | 32 | écrit, contrôle OK |
| ar | ar | 27 | écrit, contrôle OK |
| sg | sg | 13 | écrit, contrôle OK |
| ir | ir | 36 | écrit, contrôle OK |
| ph | ph | 33 | écrit, contrôle OK |
| tw | tw | 23 | écrit, contrôle OK |
| gb | gb | 39 | écrit, contrôle OK |
| ie | ie | 15 | écrit, contrôle OK |
| eg | eg | 27 | écrit, contrôle OK |
| mg | mg | 22 | écrit, contrôle OK |
| de | de | 38 | écrit, contrôle OK |
| at | at | 25 | écrit, contrôle OK |
| gh | gh | 25 | écrit, contrôle OK |
| za | za | 25 | écrit, contrôle OK |
| co | co | 32 | écrit, contrôle OK |
| ve | ve | 22 | écrit, contrôle OK |
| cu | cu | 19 | écrit, contrôle OK |
| jm | jm | 17 | écrit, contrôle OK |
| ht | ht | 14 | écrit, contrôle OK |
| il | il | 16 | écrit, contrôle OK |
| sy | sy | 12 | écrit, contrôle OK |
| am | am | 15 | écrit, contrôle OK |
| se | se | 20 | écrit, contrôle OK |
| no | no | 14 | écrit, contrôle OK |
| dk | dk | 13 | écrit, contrôle OK |
| fi | fi | 13 | écrit, contrôle OK |
| pl | pl | 29 | écrit, contrôle OK |
| hu | hu | 19 | écrit, contrôle OK |
| cz | cz | 9 | écrit, contrôle OK |
| ch | ch | 16 | écrit, contrôle OK |
| be | be | 15 | écrit, contrôle OK |
| nl | nl | 16 | écrit, contrôle OK |
| ke | ke | 19 | écrit, contrôle OK |
| tz | tz | 6 | écrit, contrôle OK |
| ml | ml | 6 | écrit, contrôle OK |
| bf | bf | 6 | écrit, contrôle OK |
| mu | mu | 14 | écrit, contrôle OK |
| re | re | 13 | écrit, contrôle OK |
| gp | gp | 18 | écrit, contrôle OK |
| cd | cd | 15 | écrit, contrôle OK |
| cl | cl | 19 | écrit, contrôle OK |
| ec | ec | 7 | écrit, contrôle OK |
| bo | bo | 5 | écrit, contrôle OK |
| uy | uy | 7 | écrit, contrôle OK |
| ua | ua | 9 | écrit, contrôle OK |
| ru | ru | 15 | écrit, contrôle OK |
| ge | ge | 12 | écrit, contrôle OK |
| ro | ro | 14 | écrit, contrôle OK |
| kh | kh | 6 | écrit, contrôle OK |
| la | la | 5 | écrit, contrôle OK |
| mm | mm | 5 | écrit, contrôle OK |
| uz | uz | 8 | écrit, contrôle OK |
| hr | hr | 7 | écrit, contrôle OK |
| rs | rs | 13 | écrit, contrôle OK |
| al | al | 5 | écrit, contrôle OK |
| lt | lt | 6 | écrit, contrôle OK |
| np | np | 12 | écrit, contrôle OK |
| lk | lk | 14 | écrit, contrôle OK |
| pk | pk | 14 | écrit, contrôle OK |
| bd | bd | 7 | écrit, contrôle OK |
| sa | sa | 9 | écrit, contrôle OK |
| iq | iq | 7 | écrit, contrôle OK |
| jo | jo | 7 | écrit, contrôle OK |
| ye | ye | 6 | écrit, contrôle OK |
| au | au | 14 | écrit, contrôle OK |
| nz | nz | 12 | écrit, contrôle OK |
| pf | pf | 6 | écrit, contrôle OK |
| nc | nc | 5 | écrit, contrôle OK |
| gt | gt | 8 | écrit, contrôle OK |
| hn | hn | 6 | écrit, contrôle OK |
| cr | cr | 6 | écrit, contrôle OK |
| do | do | 8 | écrit, contrôle OK |
| gn | gn | 5 | écrit, contrôle OK |
| bj | bj | 7 | écrit, contrôle OK |
| ga | ga | 6 | écrit, contrôle OK |
| ao | ao | 7 | écrit, contrôle OK |
| hk | hk | 10 | écrit, contrôle OK |
| az | az | 6 | écrit, contrôle OK |
| is | is | 5 | écrit, contrôle OK |
| mt | mt | 6 | écrit, contrôle OK |
| sk | sk | 5 | écrit, contrôle OK |
| bg | bg | 7 | écrit, contrôle OK |
| ba | ba | 5 | écrit, contrôle OK |
| lv | lv | 5 | écrit, contrôle OK |
| ee | ee | 5 | écrit, contrôle OK |
| cy | cy | 5 | écrit, contrôle OK |
| kz | kz | 5 | écrit, contrôle OK |
| sc | sc | 5 | écrit, contrôle OK |
| tg | tg | 5 | écrit, contrôle OK |
| cv | cv | 5 | écrit, contrôle OK |
| mz | mz | 5 | écrit, contrôle OK |
| cg | cg | 5 | écrit, contrôle OK |
| pr | pr | 5 | écrit, contrôle OK |
| sv | sv | 5 | écrit, contrôle OK |
| fr | fr | 100 | écrit, contrôle OK |
| mn | mn | 5 | écrit, contrôle OK |
| af | af | 5 | écrit, contrôle OK |
| ae | ae | 5 | écrit, contrôle OK |
| kg | kg | 5 | écrit, contrôle OK |
| tj | tj | 5 | écrit, contrôle OK |
| tm | tm | 5 | écrit, contrôle OK |
| ni | ni | 5 | écrit, contrôle OK |
| pa | pa | 5 | écrit, contrôle OK |
| py | py | 5 | écrit, contrôle OK |
| fj | fj | 5 | écrit, contrôle OK |
| bz | bz | 5 | écrit, contrôle OK |
| gy | gy | 5 | écrit, contrôle OK |
| bt | bt | 5 | écrit, contrôle OK |
| mv | mv | 5 | écrit, contrôle OK |
| bn | bn | 5 | écrit, contrôle OK |
| tl | tl | 5 | écrit, contrôle OK |
| sr | sr | 5 | écrit, contrôle OK |
| tt | tt | 5 | écrit, contrôle OK |
| bb | bb | 5 | écrit, contrôle OK |
| ws | ws | 5 | écrit, contrôle OK |
| to | to | 5 | écrit, contrôle OK |
## Pays suivants (vagues 2 et +)

Afrique : cm Cameroun, ma Maroc, dz Algérie, tn Tunisie, eg Égypte, et Éthiopie, ng Nigeria, gh Ghana, ml Mali, bf Burkina Faso, gn Guinée, cd RD Congo, cg Congo, ga Gabon, za Afrique du Sud, ke Kenya, tz Tanzanie, mg Madagascar, mu Maurice, re Réunion, sc Seychelles, ao Angola, mz Mozambique, bj Bénin, tg Togo, cv Cap-Vert.
Moyen-Orient : lb Liban, tr Turquie, ir Iran, il Israël, sy Syrie, jo Jordanie, iq Irak, sa Arabie saoudite, ae Émirats, ye Yémen, am Arménie, ge Géorgie, az Azerbaïdjan.
Asie : id Indonésie, my Malaisie, sg Singapour, ph Philippines, kh Cambodge, la Laos, mm Birmanie, tw Taïwan, hk Hong Kong, mn Mongolie, np Népal, lk Sri Lanka, bd Bangladesh, pk Pakistan, af Afghanistan, uz Ouzbékistan, kz Kazakhstan.
Europe : fr France (régions), es Espagne, pt Portugal, gr Grèce, de Allemagne, at Autriche, ch Suisse, be Belgique, nl Pays-Bas, gb Royaume-Uni, ie Irlande, se Suède, no Norvège, dk Danemark, fi Finlande, is Islande, pl Pologne, cz Tchéquie, sk Slovaquie, hu Hongrie, ro Roumanie, bg Bulgarie, rs Serbie, hr Croatie, ba Bosnie, al Albanie, ua Ukraine, ru Russie, lt Lituanie, lv Lettonie, ee Estonie, cy Chypre, mt Malte.
Amériques : us États-Unis, ca Canada, br Brésil, pe Pérou, ar Argentine, co Colombie, ve Venezuela, cl Chili, ec Équateur, bo Bolivie, uy Uruguay, py Paraguay, cu Cuba, jm Jamaïque, ht Haïti, do République dominicaine, pr Porto Rico, gt Guatemala, sv Salvador, hn Honduras, ni Nicaragua, cr Costa Rica, pa Panama, gp Antilles françaises.
Océanie : au Australie, nz Nouvelle-Zélande, pf Polynésie, nc Nouvelle-Calédonie, fj Fidji.

## Moteur (29/11, `C:\dev\wt-pl-moteur`, branche `claude/recettes-monde-moteur`)

Fait et commité (80840ef…4c0e428) : segment monde, ids `w-`, `mondePacks.js` (CDN + cache), écrans, `build-monde.js`, `publier-monde.js --verifier`, `envoyer-monde.sh` (non lancé), `MONDE.md`, tests. Perf : échecs dus à la charge de la machine, à relancer au calme.
Assemblage final : fusionner `claude/recettes-monde` dans la branche moteur, `build-monde.js --integrer-ingredients` puis build, validate-menus, npm test, puis ENVOYER LES TEXTES SUR S3 AVANT toute OTA (`publier-monde.js --verifier`).
