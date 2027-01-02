// Suivi du jour (volet Aujourd'hui de Muscu, seul endroit du suivi depuis le retrait de la page plein écran
// « Voir tout mon suivi ») : jour affiché avec flèches ‹ ›, humeur, nuit, énergie, repas du plan à cocher,
// repas libres, séance et « Ce qui a été accompli » avec la série de jours réussis ; poids et eau d'un jour
// passé. Données : lib/menus/suivi.js (MENUS_SUIVI), Muscu et plan de la semaine en lecture.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useTranslation } from 'react-i18next';
import useT from '../useT';
import ShareLink from '../ShareLink';
import useProposal from '../useProposal';
import { LIEN_PEARL_LIST, progressShareText } from '../../../lib/menus/partage';
import AjoutRepas from './AjoutRepas';
import RepasPhoto from '../photo/RepasPhoto';
import { useMuscu } from '../muscu/MuscuContext';
import { useDroitsPearlOne } from '../../../services/pearlOne';
import { mealSide } from '../../../lib/menus/sides';
import { CarteRebond, CocheCascade, RebondVerres } from './AnimationsSuivi';
import { C, Titre, Etiquette, Bouton, Rond, Coche, BarreFine, Visage } from './kit';
import { ESPACE } from '../../ui/marche';
import {
  SOMMEIL_DEFAUT,
  defaultSuivi,
  dateDe,
  contexteJour,
  dernierPoids,
  serieJours,
  totauxJour,
  setPoids,
  addEau,
  setSommeil,
  setHumeur,
  setSeance,
  ajouterRepas,
  retirerRepas,
  basculerRepas,
  repasDuPlan,
  apportsRepas,
  repasMange,
  texteKcalSansObjectif,
  lirePoidsSaisi,
  peseeEnAttente,
  toutLePlanMange,
  libresDeLaVeille,
  commeHier,
} from '../../../lib/menus/suivi';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { jourVoisin } from './navigationJour';
import { leger, selection } from '../../../lib/natif/haptique';
import { jouerSon } from '../../../lib/natif/sons';
import { demanderAvisApresMoment } from '../../../services/avisStore';

const fmt1 = (n, lang) =>
  Number(n).toLocaleString(lang || 'fr', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const heures = (h, t) => {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return mm
    ? t('suivi.heuresMinutes', { h: hh, m: String(mm).padStart(2, '0') })
    : t('suivi.heures', { h: hh });
};

/**
 * Carte repliable « Mon suivi du jour » de l'onglet Muscu (volet Aujourd'hui) : humeur, nuit, énergie, repas
 * du jour à cocher, ajout d'un repas (saisie ou photo), séance notée à la main, ce qui a été accompli et la
 * série. Flèches ‹ › : jour précédent / suivant sans limite dans le passé (jamais un jour à venir), pour
 * compléter un oubli. Le poids et l'eau du jour sont dans Muscu (Progrès, carte Eau) ; ceux d'un jour passé se
 * saisissent ici. L'état (suivi, ext, modifier) vient du parent (useSuivi), rien n'est relu ici.
 * date : 'AAAA-MM-JJ' (jour choisi dans la semaine, jamais à venir). appui : compteur des pilules touchées
 * (même pilule retouchée = retour à son jour). onOpenTableau : graphiques (volet Progrès).
 * feteJour : compteur des journées réussies fêtées (la carte rebondit). onFenetre(ouverte) : saisie d'un repas ouverte.
 * avisSerie : écran affiché, personne principale, suivi modifiable (demande d'avis après 7 jours de série).
 */
export function SuiviDuJour({
  m,
  date,
  appui,
  suivi,
  ext,
  modifier,
  onOpenRecipe,
  onOpenTableau,
  avisSerie = false,
  feteJour = 0,
  onFenetre,
  style,
  titreStyle,
}) {
  const t = useT();
  // Libellé de la photo du repas : clé hors du namespace « menus » (photo.repasBouton).
  const { t: tRacine } = useTranslation();
  const [ouvert, setOuvert] = useState(false);
  const [ajout, setAjout] = useState(false);
  const [photo, setPhoto] = useState(false);
  const { iaAutorisee, pret } = useDroitsPearlOne();
  // Fenêtre de saisie ouverte : une fête attend sa fermeture.
  const saisieOuverte = ajout || photo;
  useEffect(() => {
    if (!saisieOuverte || !onFenetre) return undefined;
    onFenetre(true);
    return () => onFenetre(false);
  }, [saisieOuverte, onFenetre]);
  const menus = m || {};
  // Personne affichée par Muscu (null = principale) : ses kcal, comme dans Ma semaine.
  const muscu = useMuscu();
  const pour = { profile: menus.profile, personneId: (muscu && muscu.personneId) || null };
  const lang = menus.lang;
  // Jour choisi aux flèches ‹ › ; null = le jour donné par le parent (pilule de la semaine). Toute pilule
  // touchée, même celle déjà choisie, reprend la main.
  const [jourChoisi, setJourChoisi] = useState(null);
  useEffect(() => setJourChoisi(null), [date, appui]);
  const aujourdhui = dateDe();
  const jourVu = jourChoisi || date || aujourdhui;
  const estAujourdhui = jourVu === aujourdhui;
  const veille = jourVoisin(jourVu, -1, aujourdhui);
  const lendemain = jourVoisin(jourVu, 1, aujourdhui);
  // Jour des flèches différent de la pilule de la semaine : lien pour revenir au jour de la pilule.
  const jourPilule = date || aujourdhui;
  const horsPilule = !!jourChoisi && jourChoisi !== jourPilule;
  const libelleJour = (d) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(lang || 'fr', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  // Poids ajusté mais pas enregistré : jamais reporté sur un autre jour.
  const [brouillonPoids, setBrouillonPoids] = useState(null);
  const suiviSur = suivi || defaultSuiviVide;
  const extSur = ext || EXT_VIDE;
  const ecrire = useCallback(
    (fn) => (typeof modifier === 'function' ? modifier(fn) : Promise.resolve(null)),
    [modifier]
  );

  // Pesée d'un jour passé enregistrée d'elle-même 1,5 s après le dernier changement, et en quittant
  // l'écran ou le jour affiché (toujours sur le jour où elle a été saisie).
  const [saisie, setSaisie] = useState(null); // texte tapé au clavier, null = pas de saisie en cours
  const enAttente = useRef(null); // { date, kg } pas encore enregistré
  const ecrireRef = useRef(ecrire);
  ecrireRef.current = ecrire;
  const enregistrerAttente = useCallback(() => {
    const x = enAttente.current;
    enAttente.current = null;
    return x ? Promise.resolve(ecrireRef.current((v) => setPoids(v, x.date, x.kg))) : null;
  }, []);
  // Autre jour affiché : la pesée en attente part sur son jour, le brouillon n'est jamais reporté.
  useEffect(() => {
    enregistrerAttente();
    setSaisie(null);
    setBrouillonPoids(null);
  }, [jourVu, enregistrerAttente]);
  const dateDuBrouillon = useRef(jourVu); // jour affiché au rendu précédent
  useEffect(() => {
    const dateAvant = dateDuBrouillon.current;
    dateDuBrouillon.current = jourVu;
    enAttente.current = peseeEnAttente(dateAvant, jourVu, brouillonPoids);
    if (!enAttente.current) return undefined;
    const kg = brouillonPoids;
    const id = setTimeout(() => {
      // Brouillon retiré une fois la pesée écrite (aucun retour visible à l'ancienne valeur).
      const p = enregistrerAttente();
      if (p) p.finally(() => setBrouillonPoids((b) => (b === kg ? null : b)));
    }, 1500);
    return () => clearTimeout(id);
  }, [brouillonPoids, jourVu, enregistrerAttente]);
  useEffect(() => () => enregistrerAttente(), [enregistrerAttente]);

  const recetteDe = useCallback(
    (id) =>
      menus.recipeById && typeof menus.recipeById.get === 'function'
        ? menus.recipeById.get(id)
        : null,
    [menus.recipeById]
  );
  const opts = useMemo(
    () => ({ muscu: extSur.muscu, log: extSur.log, sante: extSur.sante, plan: menus.plan, recetteDe }),
    [extSur, menus.plan, recetteDe]
  );
  const ctx = useMemo(() => contexteJour(suiviSur, jourVu, opts), [suiviSur, jourVu, opts]);
  const { jour, objectifs, entrainement, prevus, acc } = ctx;
  const tot = useMemo(() => totauxJour(jour), [jour]);
  // Série calculée seulement carte ouverte (jusqu'à 120 jours relus) ; repliée, le résumé s'en passe.
  const serie = useMemo(
    () => (ouvert ? serieJours((d) => contexteJour(suiviSur, d, opts).acc.reussi, jourVu, 120) : 0),
    [ouvert, suiviSur, jourVu, opts]
  );
  const offerGoal = useProposal(`suivi-jour:${jourVu}`, !!acc.reussi && jourVu === dateDe());

  // 7 jours de série réussie (serieJours) : avis sur le store proposé, au plus une fois tous les 120 jours
  // (services/avisStore.js), pour la personne principale et sur la journée en cours seulement.
  useEffect(() => {
    if (!avisSerie || !estAujourdhui || serie < 7) return undefined;
    const id = setTimeout(() => demanderAvisApresMoment({ moment: 'serie', serie }).catch(() => {}), 2500);
    return () => clearTimeout(id);
  }, [avisSerie, estAujourdhui, serie]);

  const sommeil = jour.sommeilH !== undefined ? jour.sommeilH : SOMMEIL_DEFAUT;
  const lignesMontre = [
    jour.fcRepos !== undefined ? ['fcRepos', t('suivi.bpm', { n: jour.fcRepos })] : null,
    jour.seancesMontre
      ? [
          'seancesMontre',
          `${t('suivi.seancesN', { count: jour.seancesMontre.nombre, n: jour.seancesMontre.nombre })}, ${t('suivi.minN', { n: jour.seancesMontre.minutes })}`,
        ]
      : null,
    jour.masseGrasse !== undefined ? ['masseGrasse', t('suivi.pourcent', { n: fmt1(jour.masseGrasse, lang) })] : null,
    jour.distanceKm !== undefined ? ['distance', t('suivi.km', { n: fmt1(jour.distanceKm, lang) })] : null,
  ].filter(Boolean);
  const accompagnement = (meal) => (menus.recipeById ? mealSide(meal, menus.recipeById) : null);
  const basculer = (meal) => {
    const r = recetteDe(meal.recipeId);
    const titre = menus.texts ? menus.texts.recipeTitle(meal.recipeId) : '';
    // Repas coché mangé : tapotement léger et son « repas mangé » ; décoché : retour de sélection, sans son.
    if (repasMange(suiviSur, jourVu, `menu:${meal.key}`, meal.recipeId)) selection();
    else {
      leger();
      jouerSon('repas_mange');
    }
    ecrire((x) => basculerRepas(x, jourVu, repasDuPlan(meal, r, titre, accompagnement(meal), pour)));
  };
  const libres = jour.repas.filter((r) => r.source === 'libre');
  const hier = useMemo(() => libresDeLaVeille(suiviSur, jourVu), [suiviSur, jourVu]);
  const manges = prevus.filter((x) =>
    repasMange(suiviSur, jourVu, `menu:${x.key}`, x.recipeId)
  ).length;
  const fiche = extSur.muscu;
  const minutesSeance = fiche && fiche.trainMin ? fiche.trainMin : 45;

  // Poids d'un jour passé (le jour même : carte Poids de Progrès) : dernière pesée connue par défaut.
  const poidsRef = useMemo(
    () => dernierPoids(suiviSur, jourVu, extSur, fiche && fiche.weightKg ? fiche.weightKg : 70),
    [suiviSur, jourVu, extSur, fiche]
  );
  const poidsAffiche =
    brouillonPoids !== null ? brouillonPoids : jour.poids !== undefined ? jour.poids : poidsRef;
  const peseeFaite = jour.poids !== undefined && brouillonPoids === null;
  // Forme fonctionnelle : l'appui long répète le changement sans valeur périmée entre deux pas.
  const changerPoids = (d) => {
    setSaisie(null);
    setBrouillonPoids((b) =>
      Math.min(400, Math.max(20, Math.round(((b !== null ? b : poidsAffiche) + d) * 10) / 10))
    );
  };
  const enregistrerPoids = () => {
    const kg = poidsAffiche;
    enAttente.current = null;
    setBrouillonPoids(null);
    ecrire((x) => setPoids(x, jourVu, kg));
  };
  const taperPoids = (txt) => {
    setSaisie(txt);
    const kg = lirePoidsSaisi(txt);
    if (kg !== null) setBrouillonPoids(kg);
  };

  return (
    <CarteRebond signal={feteJour} style={[s.sdjCarte, style]}>
      <TouchableOpacity
        onPress={() => setOuvert((v) => !v)}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityState={{ expanded: ouvert }}
        style={s.sdjTete}
      >
        <View style={{ flex: 1 }}>
          <Titre style={[{ marginBottom: 0 }, titreStyle]}>
            {t('suivi.monSuiviDuJour', 'Mon suivi du jour')}
          </Titre>
          <Text style={s.aide} numberOfLines={1}>
            {objectifs.kcal > 0
              ? t('suivi.kcalSur', { mange: tot.kcal, vise: objectifs.kcal })
              : tot.kcal > 0 || prevus.length
                ? texteKcalSansObjectif(t, tot.kcal, manges, prevus.length)
                : t('suivi.sansObjectif', 'Notez vos repas et votre poids')}
            {objectifs.kcal > 0 && prevus.length
              ? ` · ${t('suivi.accRepas', { x: manges, y: prevus.length })}`
              : ''}
          </Text>
        </View>
        <Ionicons name={ouvert ? 'chevron-up' : 'chevron-down'} size={20} color={C.muted} />
      </TouchableOpacity>

      {ouvert ? (
        <View>
          {/* Jour affiché : celui de la semaine par défaut, flèches pour remonter sans limite. */}
          <View style={[s.ligne, s.sdjJour]}>
            <Rond
              icone="chevron-back"
              label={t('suivi.jourPrecedent')}
              disabled={!veille}
              onPress={() => veille && setJourChoisi(veille)}
            />
            <View style={s.sdjJourMilieu}>
              <Text style={s.sdjJourTitre} numberOfLines={1}>
                {estAujourdhui ? t('suivi.aujourdhui') : t('suivi.ceJourLa')}
              </Text>
              <Text style={s.date} numberOfLines={1} accessibilityLiveRegion="polite">
                {libelleJour(jourVu)}
              </Text>
            </View>
            <Rond
              icone="chevron-forward"
              label={t('suivi.jourSuivant')}
              disabled={!lendemain}
              onPress={() => lendemain && setJourChoisi(lendemain)}
            />
          </View>
          {horsPilule ? (
            <TouchableOpacity
              onPress={() => setJourChoisi(null)}
              accessibilityRole="button"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={s.sdjRevenir}
            >
              <Text style={s.sdjRevenirTxt} numberOfLines={1}>
                {t('suivi.revenirAuJour', {
                  jour: libelleJour(jourPilule),
                  defaultValue: 'Revenir au {{jour}}',
                })}
              </Text>
            </TouchableOpacity>
          ) : null}

          {/* Jour passé : poids et eau de ce jour-là (oubli à compléter). */}
          {!estAujourdhui ? (
            <View style={s.sdjBloc}>
              <Etiquette>{t('suivi.poids')}</Etiquette>
              <View style={s.ligne}>
                <Rond
                  icone="remove"
                  label={t('suivi.moins')}
                  onPress={() => changerPoids(-0.1)}
                  onRepeat={() => changerPoids(-0.1)}
                />
                {saisie !== null ? (
                  <TextInput
                    style={[s.valeur, s.saisie]}
                    value={saisie}
                    onChangeText={taperPoids}
                    onBlur={() => setSaisie(null)}
                    onSubmitEditing={() => setSaisie(null)}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    maxLength={5}
                    autoFocus
                    selectTextOnFocus
                    accessibilityLabel={t('suivi.taperPoids')}
                  />
                ) : (
                  <TouchableOpacity
                    onPress={() => setSaisie(fmt1(poidsAffiche, lang))}
                    accessibilityRole="button"
                    accessibilityLabel={t('suivi.taperPoids')}
                    accessibilityHint={t('suivi.kg', { n: fmt1(poidsAffiche, lang) })}
                    style={s.valeurZone}
                  >
                    <Text style={s.valeur} numberOfLines={1} accessibilityLiveRegion="polite">
                      {t('suivi.kg', { n: fmt1(poidsAffiche, lang) })}
                    </Text>
                  </TouchableOpacity>
                )}
                <Rond
                  icone="add"
                  label={t('suivi.plus')}
                  onPress={() => changerPoids(0.1)}
                  onRepeat={() => changerPoids(0.1)}
                />
              </View>
              {peseeFaite ? (
                <View style={s.fait}>
                  <Ionicons name="checkmark-circle" size={16} color={C.terraDark} />
                  <TexteEquilibre style={s.faitTxt}>
                    {jour.poidsSource === 'muscu'
                      ? t('suivi.peseeMuscu')
                      : jour.poidsSource === 'sante'
                        ? t('suivi.peseeSante', { defaultValue: 'Pesée reprise de votre santé connectée' })
                        : t('suivi.peseeFaite')}
                  </TexteEquilibre>
                </View>
              ) : (
                <View style={s.boutons}>
                  <Bouton
                    petit
                    blanc
                    label={t('suivi.enregistrerPoids')}
                    onPress={enregistrerPoids}
                    style={{ marginTop: ESPACE.m }}
                  />
                </View>
              )}
            </View>
          ) : null}
          {!estAujourdhui ? (
            <View style={[s.ligne, s.sdjBloc]}>
              <View style={{ flex: 1 }}>
                <Etiquette style={{ marginBottom: 0 }}>{t('suivi.eau')}</Etiquette>
                <RebondVerres verres={jour.eau} jour={jourVu}>
                  <Text style={s.valeurPetite}>
                    {t('suivi.verres', { count: jour.eau, n: jour.eau })}
                  </Text>
                </RebondVerres>
                <TexteEquilibre style={s.aide}>
                  {t('suivi.objectifVerres', { n: objectifs.eauVerres })}
                </TexteEquilibre>
              </View>
              <Rond
                icone="remove"
                label={t('suivi.moinsVerre')}
                disabled={jour.eau <= 0}
                onPress={() => ecrire((x) => addEau(x, jourVu, -1, jour.eau))}
              />
              <View style={{ width: ESPACE.s }} />
              <Rond
                icone="add"
                label={t('suivi.plusVerre')}
                onPress={() => ecrire((x) => addEau(x, jourVu, 1, jour.eau))}
              />
            </View>
          ) : null}

          {/* Montre et balance (santé connectée, lecture seule) : seulement les valeurs reçues ce jour-là */}
          {lignesMontre.length ? (
            <View style={s.sdjBloc}>
              <Etiquette>{t('suivi.montre')}</Etiquette>
              {lignesMontre.map(([k, v]) => (
                <View key={k} style={s.ligneJour}>
                  <Text style={s.ligneNom} numberOfLines={1}>{t(`suivi.g_${k}`)}</Text>
                  <Text style={s.ligneVal} numberOfLines={1}>{v}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <Etiquette style={s.sdjEtiquette}>{t('suivi.humeur')}</Etiquette>
          <View style={s.visages}>
            {[1, 2, 3, 4, 5].map((n) => (
              <TouchableOpacity
                key={n}
                onPress={() => ecrire((x) => setHumeur(x, jourVu, jour.humeur === n ? null : n))}
                accessibilityRole="button"
                accessibilityState={{ selected: jour.humeur === n }}
                accessibilityLabel={t(`suivi.humeur${n}`)}
              >
                <Visage n={n} on={jour.humeur === n} taille={40} />
              </TouchableOpacity>
            ))}
          </View>

          <View style={[s.ligne, s.sdjBloc]}>
            <View style={{ flex: 1 }}>
              <Etiquette style={{ marginBottom: 0 }}>{t('suivi.nuit')}</Etiquette>
              <Text style={s.valeurPetite}>{heures(sommeil, t)}</Text>
              <TexteEquilibre style={s.aide}>
                {jour.sommeilH !== undefined ? t('suivi.nuitNotee') : t('suivi.nuitParDefaut')}
              </TexteEquilibre>
            </View>
            <Rond
              icone="remove"
              label={t('suivi.moinsDemiHeure')}
              disabled={sommeil <= 0}
              onPress={() => ecrire((x) => setSommeil(x, jourVu, sommeil - 0.5))}
            />
            <View style={{ width: ESPACE.s }} />
            <Rond
              icone="add"
              label={t('suivi.plusDemiHeure')}
              onPress={() => ecrire((x) => setSommeil(x, jourVu, sommeil + 0.5))}
            />
          </View>

          <View style={s.sdjBloc}>
            <Etiquette>{t('suivi.energie')}</Etiquette>
            {objectifs.kcal > 0 ? (
              <View style={{ flexDirection: 'row' }}>
                <BarreFine valeur={tot.kcal} max={objectifs.kcal} hauteur={6} />
              </View>
            ) : null}
            {[
              ['proteines', tot.prot, objectifs.prot],
              ['glucides', tot.gluc, objectifs.gluc],
              ['lipides', tot.lip, objectifs.lip],
            ].map(([cle, g, vise]) => (
              <View key={cle} style={s.macro}>
                <Text style={s.macroNom} numberOfLines={1}>
                  {t(`suivi.${cle}`)}
                </Text>
                <BarreFine valeur={g} max={vise || Math.max(g, 1)} couleur={C.muted} />
                <Text style={s.macroVal} numberOfLines={1}>
                  {vise
                    ? t('suivi.gSur', { g: Math.round(g), vise })
                    : t('suivi.g', { g: Math.round(g) })}
                </Text>
              </View>
            ))}
            {tot.n > 0 ? (
              <TexteEquilibre style={s.note}>{t('suivi.estimation')}</TexteEquilibre>
            ) : null}
            {/* Objectifs indicatifs : même mention que l'écran Nutrition. */}
            {objectifs.kcal > 0 ? (
              <TexteEquilibre style={s.note}>{t('nutri.disclaimer')}</TexteEquilibre>
            ) : null}
          </View>

          <View style={s.sdjBloc}>
            <Etiquette>{t('suivi.repasDuJour')}</Etiquette>
            {prevus.length === 0 ? (
              <TexteEquilibre style={s.aide}>{t('suivi.aucunRepasPrevu')}</TexteEquilibre>
            ) : null}
            {prevus.map((meal) => {
              const on = repasMange(suiviSur, jourVu, `menu:${meal.key}`, meal.recipeId);
              const r = recetteDe(meal.recipeId);
              // Déjà coché : les kcal enregistrées ce jour-là.
              const note = on ? jour.repas.find((x) => x.id === `menu:${meal.key}`) : null;
              const kcal = note ? note.kcal : apportsRepas(meal, r, accompagnement(meal), pour).kcal;
              return (
                <View key={meal.key} style={s.repas}>
                  <Coche on={on} onPress={() => basculer(meal)} label={t('suivi.mange')} />
                  <TouchableOpacity
                    style={{ flex: 1, marginStart: 12 }}
                    onPress={() => onOpenRecipe && onOpenRecipe(meal.recipeId, meal.key)}
                    accessibilityRole="button"
                  >
                    <Text style={s.repasCreneau}>{t(`slot.${meal.slot}`)}</Text>
                    <Text style={[s.repasTitre, on && s.repasFait]} numberOfLines={2}>
                      {menus.texts ? menus.texts.recipeTitle(meal.recipeId) : ''}
                    </Text>
                  </TouchableOpacity>
                  <Text style={s.repasKcal} numberOfLines={1}>
                    {t('suivi.kcalN', {
                      n: Math.round(kcal),
                    })}
                  </Text>
                </View>
              );
            })}
            {libres.map((r) => (
              <View key={r.id} style={s.repas}>
                <Coche on />
                <View style={{ flex: 1, marginStart: 12 }}>
                  <Text style={s.repasCreneau}>{t('suivi.ajoute')}</Text>
                  <Text style={s.repasTitre} numberOfLines={2}>
                    {(r.recetteId && menus.texts && recetteDe(r.recetteId) && menus.texts.recipeTitle(r.recetteId)) ||
                      r.titre ||
                      t('suivi.repasLibre')}
                  </Text>
                </View>
                <Text style={s.repasKcal} numberOfLines={1}>
                  {t('suivi.kcalN', { n: r.kcal })}
                </Text>
                <TouchableOpacity
                  onPress={() => ecrire((x) => retirerRepas(x, jourVu, r.id))}
                  accessibilityRole="button"
                  accessibilityLabel={t('suivi.retirer')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={{ marginStart: ESPACE.m }}
                >
                  <Ionicons name="close" size={18} color={C.faint} />
                </TouchableOpacity>
              </View>
            ))}
            {prevus.length > 0 && manges < prevus.length ? (
              <Bouton
                petit
                icone="checkmark-done-outline"
                label={t('suivi.toutLePlanMange')}
                onPress={() => {
                  // repas restants marqués mangés d'un coup : un seul son « repas mangé »
                  jouerSon('repas_mange');
                  ecrire((x) =>
                    toutLePlanMange(
                      x,
                      jourVu,
                      prevus.map((meal) =>
                        repasDuPlan(
                          meal,
                          recetteDe(meal.recipeId),
                          menus.texts ? menus.texts.recipeTitle(meal.recipeId) : '',
                          accompagnement(meal),
                          pour
                        )
                      )
                    )
                  );
                }}
                style={{ marginTop: ESPACE.m, alignSelf: 'flex-start' }}
              />
            ) : null}
            <View style={s.boutons}>
              {hier.length > 0 ? (
                <Bouton
                  blanc
                  petit
                  icone="repeat-outline"
                  label={t('suivi.commeHier')}
                  onPress={() => ecrire((x) => commeHier(x, jourVu))}
                  style={{ marginTop: ESPACE.m, marginEnd: ESPACE.m }}
                />
              ) : null}
              <Bouton
                blanc
                petit
                icone="add"
                label={t('suivi.ajouterRepas')}
                onPress={() => setAjout(true)}
                style={{ marginTop: ESPACE.m, marginEnd: ESPACE.m }}
              />
              <Bouton
                blanc
                petit
                icone="camera-outline"
                label={tRacine('photo.repasBouton')}
                onPress={() => setPhoto(true)}
                style={{ marginTop: ESPACE.m }}
              />
            </View>
          </View>

          {/* Séance notée à la main (sport hors Muscu) : la séance terminée dans Muscu est reprise d'elle-même. */}
          {jour.seance.source !== 'muscu' ? (
            <View style={s.sdjBloc}>
              <Etiquette>{t('suivi.seanceDuJour')}</Etiquette>
              <TexteEquilibre style={s.aide}>
                {jour.seance.faite
                  ? jour.seance.minutes
                    ? t('suivi.seanceFaiteMin', { n: jour.seance.minutes })
                    : t('suivi.seanceFaite')
                  : entrainement
                    ? t('suivi.seancePrevue')
                    : t('suivi.repos')}
              </TexteEquilibre>
              <View style={s.boutons}>
                <Bouton
                  petit
                  blanc
                  label={jour.seance.faite ? t('suivi.annulerSeance') : t('suivi.marquerSeance')}
                  onPress={() =>
                    ecrire((x) =>
                      setSeance(
                        x,
                        jourVu,
                        jour.seance.faite ? null : { faite: true, minutes: minutesSeance }
                      )
                    )
                  }
                  style={{ marginTop: ESPACE.m }}
                />
              </View>
            </View>
          ) : null}

          <View style={s.sdjBloc}>
            <Etiquette>{t('suivi.accompli')}</Etiquette>
            {acc.items.map((it, i) => (
              <View key={it.cle} style={s.acc}>
                <CocheCascade signal={feteJour} rang={i}>
                  <Coche on={it.ok} taille={22} />
                </CocheCascade>
                <Text style={[s.accTxt, !it.ok && { color: C.muted }]}>
                  {it.cle === 'repas'
                    ? prevus.length
                      ? t('suivi.accRepas', { x: manges, y: prevus.length })
                      : t('suivi.accRepasLibre', { count: it.x, n: it.x })
                    : it.cle === 'seance' && it.repos
                      ? t('suivi.accRepos')
                      : t(`suivi.acc_${it.cle}`)}
                </Text>
              </View>
            ))}
            <View style={s.serie}>
              <Text style={s.serieN}>{serie}</Text>
              <Text style={s.serieTxt}>{t('suivi.serie', { count: serie })}</Text>
            </View>
            <TexteEquilibre style={s.note}>{t('suivi.serieAide')}</TexteEquilibre>
            {offerGoal ? (
              <ShareLink
                label={t('viral.goalShare')}
                message={progressShareText({
                  message: t('viral.goalMsg'),
                  link: LIEN_PEARL_LIST,
                  signature: t('share.signature'),
                })}
                etape="partage_suivi"
                style={{ marginTop: 12 }}
              />
            ) : null}
          </View>

          {onOpenTableau ? (
            <Bouton
              blanc
              petit
              icone="stats-chart-outline"
              label={t('suivi.voirTableau')}
              onPress={onOpenTableau}
              style={{ marginTop: ESPACE.l }}
            />
          ) : null}
        </View>
      ) : null}

      <AjoutRepas
        visible={ajout}
        m={menus}
        onClose={() => setAjout(false)}
        onAjouter={(r) => ecrire((x) => ajouterRepas(x, jourVu, r))}
      />
      <RepasPhoto
        visible={photo}
        onClose={() => setPhoto(false)}
        langue={lang}
        membre={iaAutorisee && pret}
        onAjouter={(r) => ecrire((x) => ajouterRepas(x, jourVu, r))}
        onSaisieManuelle={() => setAjout(true)}
      />
    </CarteRebond>
  );
}

const EXT_VIDE = { muscu: null, log: [], sante: {} };
const defaultSuiviVide = defaultSuivi();

const s = creerStyles(() => ({
  date: { fontSize: 14, color: C.muted, marginTop: 2 },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  valeur: {
    fontWeight: '700',
    fontSize: 26,
    color: C.ink,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  valeurZone: { flex: 1, minHeight: 44, justifyContent: 'center' },
  saisie: { flex: 1, minHeight: 44, paddingVertical: 0 },
  valeurPetite: { fontWeight: '700', fontSize: 22, color: C.ink },
  aide: { fontSize: 13, color: C.muted, marginTop: 2 },
  note: { fontSize: 12, color: C.muted, marginTop: ESPACE.s },
  fait: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  faitTxt: { fontSize: 14, color: C.muted, marginLeft: ESPACE.s },
  visages: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  macro: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  ligneJour: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: ESPACE.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  ligneNom: { fontSize: 15, color: C.muted },
  ligneVal: {
    fontSize: 15,
    color: C.ink,
    fontWeight: '500',
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  macroNom: { width: 84, fontSize: 13, color: C.muted },
  macroVal: {
    width: 92,
    fontSize: 13,
    color: C.ink,
    textAlign: 'right',
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  repas: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  repasCreneau: { fontSize: 12, color: C.muted, marginBottom: 2 },
  repasTitre: { fontSize: 15, color: C.ink },
  repasFait: { color: C.muted },
  repasKcal: {
    fontSize: 13,
    color: C.muted,
    marginLeft: ESPACE.s,
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  boutons: { flexDirection: 'row', flexWrap: 'wrap' },
  acc: { flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.s },
  accTxt: { fontSize: 15, color: C.ink, marginLeft: 12, flex: 1 },
  serie: { flexDirection: 'row', alignItems: 'baseline', marginTop: ESPACE.m },
  serieN: {
    fontWeight: '700',
    fontSize: 34,
    color: C.ink,
    marginRight: 8,
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  serieTxt: { fontSize: 15, color: C.muted, flex: 1 },
  sdjCarte: { marginTop: ESPACE.m },
  sdjTete: { flexDirection: 'row', alignItems: 'center' },
  sdjEtiquette: { marginTop: ESPACE.l },
  sdjJour: { marginTop: ESPACE.l },
  sdjJourMilieu: { flex: 1, alignItems: 'center', marginHorizontal: ESPACE.s },
  sdjJourTitre: { fontWeight: '700', fontSize: 17, color: C.ink },
  sdjRevenir: { alignSelf: 'center', marginTop: ESPACE.s },
  sdjRevenirTxt: { fontSize: 14, fontWeight: '600', color: C.ink, textDecorationLine: 'underline' },
  sdjBloc: {
    marginTop: ESPACE.l,
    paddingTop: ESPACE.l,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
  },
}));
