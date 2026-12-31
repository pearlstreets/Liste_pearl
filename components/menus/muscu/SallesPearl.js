// Salles et studios de l'accueil Muscu (demande du 25/12, « comme les coachs ») : les vraies salles de sport et
// studios de yoga, pilates, danse, arts martiaux inscrits sur Pearl Streets, les plus proches d'abord, avec un
// filtre par activité. Dessous, deux boutons ouvrent dans l'app la liste et la carte des salles et des studios
// autour de soi (demande du 31/12) : la rubrique sert même hors des villes couvertes.
import React, { memo, useEffect, useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE, RAYON as RAYONS } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { MAX_FONT } from './kit';
import SectionAccueil from './SectionAccueil';
import RangeePearl from './RangeePearl';
import LieuxAutour from './LieuxAutour';
import { useKnownPlace } from '../usePearl';
import { SOUS_CATEGORIE, trierParProximite } from '../../../lib/menus/coachs';
import { SOURCES, genresPresents, regrouper } from '../../../lib/menus/salles';
import { AGE_MAX_LISTE_LOCALE_MS } from '../../../lib/boutiquesEnLigne';
import { coachsGardes, lireCoachs } from './CoachsPearl';
import {
  CLE_SALLES,
  alleger,
  auChangementDeCompte,
  compteActuel,
  ecrireGarde,
  lireGarde,
  recent,
} from './gardeSport';

let memoire = null; // salles déjà lues pendant la session
let lecture = null;

auChangementDeCompte(() => {
  memoire = null;
  lecture = null;
});

const idsCoachs = (coachs) =>
  coachs
    .filter((c) => (c.products || []).some((p) => p.subcategorySlug === SOUS_CATEGORIE))
    .map((c) => c.id);

/** Listes gardées sur le téléphone, une par sous-catégorie : { sous: { at, liste } }, 24 h au plus. */
async function sourcesGardees() {
  const g = (await lireGarde(CLE_SALLES)) || {};
  return Object.fromEntries(
    SOURCES.map((x) => [x.sous, g[x.sous]]).filter(
      ([, v]) => v && Array.isArray(v.liste) && recent(v.at, AGE_MAX_LISTE_LOCALE_MS)
    )
  );
}

const listesDe = (sources) => SOURCES.map((x) => (sources[x.sous] || {}).liste);

/** Aperçu du téléphone, sans réseau : il ne remplace jamais la relecture. */
export async function sallesGardees() {
  const [sources, coachs] = await Promise.all([sourcesGardees(), coachsGardes()]);
  return regrouper(listesDe(sources), idsCoachs(coachs));
}

export function lireSalles() {
  if (memoire) return Promise.resolve(memoire);
  if (!lecture) {
    const { getShopsByCategory } = require('../../../services/products');
    const lire = (categorie, subcategory) =>
      Promise.resolve(
        getShopsByCategory(categorie, { subcategory, parBoutique: 3, pages: 2 })
      ).catch(() => []);
    const pour = compteActuel();
    const enCours = Promise.all([lireCoachs(), ...SOURCES.map((x) => lire(x.categorie, x.sous))])
      .then(async ([coachs, ...listes]) => {
        const sources = await sourcesGardees();
        const gardees = { ...sources };
        const at = Date.now();
        // Une source vide a pu échouer (erreurs avalées) : sa dernière liste reste jusqu'à ses 24 h.
        SOURCES.forEach((x, i) => {
          const liste = Array.isArray(listes[i]) ? listes[i] : [];
          if (!liste.length) return;
          sources[x.sous] = { at, liste };
          gardees[x.sous] = { at, liste: alleger(liste) };
        });
        const salles = regrouper(listesDe(sources), idsCoachs(coachs));
        if (listes.some((l) => Array.isArray(l) && l.length)) {
          if (salles.length && pour === compteActuel()) memoire = salles;
          ecrireGarde(CLE_SALLES, gardees, pour);
        }
        return salles;
      })
      .catch(() => [])
      .finally(() => {
        if (lecture === enCours) lecture = null;
      });
    lecture = enCours;
  }
  return lecture;
}

const PLANS = [
  { cle: 'salle', icone: 'barbell-outline' },
  { cle: 'yoga', icone: 'body-outline' },
];

function SallesPearl({ t, genreDepart = '' }) {
  const lieu = useKnownPlace();
  const [salles, setSalles] = useState(memoire || []);
  // Yoga choisi : les studios de yoga d'abord ; un appui sur une puce l'emporte.
  const [genreTouche, setGenre] = useState(null);
  const [liste, setListe] = useState(null); // 'salle' ou 'yoga' : liste ouverte
  const genre = genreTouche === null ? genreDepart : genreTouche;

  useEffect(() => {
    let vivant = true;
    let relu = false;
    if (!memoire) sallesGardees().then((l) => vivant && !relu && l.length && setSalles(l));
    lireSalles().then((l) => {
      relu = true;
      if (vivant) setSalles(l);
    });
    return () => {
      vivant = false;
    };
  }, []);

  const genres = useMemo(() => genresPresents(salles), [salles]);
  const choisi = genres.includes(genre) ? genre : '';
  const tries = useMemo(
    () =>
      trierParProximite(choisi ? salles.filter((x) => x.genres.includes(choisi)) : salles, lieu),
    [salles, choisi, lieu]
  );
  const nomGenre = (c) => c.genres.map((g) => t(`muscu.salles_g_${g}`)).join(', ');

  return (
    <SectionAccueil titre={t('muscu.salles_titre')} titreNoir>
      <Text style={s.sous} maxFontSizeMultiplier={MAX_FONT}>
        {t(tries.length ? 'muscu.salles_sous' : 'muscu.salles_sous_plan')}
      </Text>
      {genres.length > 1 ? (
        <View style={s.filtres}>
          {['', ...genres].map((g) => (
            <TouchableOpacity
              key={g || 'tout'}
              style={[s.filtre, choisi === g && s.filtreActif]}
              onPress={() => setGenre(g)}
              accessibilityRole="button"
              accessibilityState={{ selected: choisi === g }}
            >
              <Text
                style={[s.filtreTexte, choisi === g && s.filtreTexteActif]}
                maxFontSizeMultiplier={MAX_FONT}
              >
                {t(g ? `muscu.salles_g_${g}` : 'muscu.salles_tout')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
      {tries.length ? <RangeePearl key={choisi} t={t} boutiques={tries} genre={nomGenre} /> : null}
      <View style={s.plans}>
        {PLANS.map((p) => (
          <TouchableOpacity
            key={p.cle}
            style={s.plan}
            activeOpacity={0.8}
            onPress={() => setListe(p.cle)}
            accessibilityRole="button"
          >
            <Ionicons name={p.icone} size={20} color={MARCHE.ink} />
            <Text style={s.planTexte} maxFontSizeMultiplier={MAX_FONT}>
              {t(`muscu.salles_plan_${p.cle}`)}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={MARCHE.muted} />
          </TouchableOpacity>
        ))}
      </View>
      {liste ? (
        <LieuxAutour
          t={t}
          genre={liste}
          boutiques={salles}
          lieu={lieu}
          onClose={() => setListe(null)}
        />
      ) : null}
    </SectionAccueil>
  );
}

export default memo(SallesPearl);

const s = creerStyles(() => ({
  sous: { fontSize: 14, lineHeight: 20, color: MARCHE.muted, marginBottom: ESPACE.s },
  filtres: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s, marginBottom: ESPACE.m },
  filtre: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: ESPACE.m,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.card,
  },
  filtreActif: { backgroundColor: MARCHE.ink, borderColor: MARCHE.ink },
  filtreTexte: { fontSize: 14, fontWeight: '600', color: MARCHE.ink },
  filtreTexteActif: { color: MARCHE.card },
  plans: { gap: ESPACE.s, marginTop: ESPACE.m },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.m,
    minHeight: 52,
    paddingHorizontal: ESPACE.m,
    paddingVertical: ESPACE.s,
    backgroundColor: MARCHE.card,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: MARCHE.border,
  },
  planTexte: { flex: 1, fontSize: 15, fontWeight: '600', color: MARCHE.ink },
}));
