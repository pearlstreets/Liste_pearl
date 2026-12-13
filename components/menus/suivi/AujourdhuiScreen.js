// Segment « Aujourd'hui » de Menus : poids, eau, nuit, humeur, énergie du jour, repas du plan à cocher,
// repas libres, séance du jour et « Ce qui a été accompli » avec la série de jours réussis.
// Données : lib/menus/suivi.js (MENUS_SUIVI), Muscu et plan de la semaine en lecture.
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { Ionicons } from '../../ui/IoniconsSens';
import useT from '../useT';
import ShareLink from '../ShareLink';
import useProposal from '../useProposal';
import { progressShareText } from '../../../lib/menus/partage';
import useSuivi from './useSuivi';
import AjoutRepas from './AjoutRepas';
import AvisLecture from './AvisLecture';
import RepasPhoto from '../photo/RepasPhoto';
import { useDroitsPearlOne } from '../../../services/pearlOne';
import usePersonnes from '../personnes/usePersonnes';
import SelecteurPersonne from '../personnes/SelecteurPersonne';
import { mealSide } from '../../../lib/menus/sides';
import {
  C,
  Carte,
  Titre,
  Etiquette,
  Bouton,
  Rond,
  Coche,
  BarreFine,
  Visage,
  SERIF,
  TAILLES,
} from './kit';
import { ESPACE } from '../../ui/marche';
import {
  SOMMEIL_DEFAUT,
  dateDe,
  decaler,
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
  repasMange,
  lirePoidsSaisi,
  peseeEnAttente,
  toutLePlanMange,
  libresDeLaVeille,
  commeHier,
} from '../../../lib/menus/suivi';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { leger, selection } from '../../../lib/natif/haptique';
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

export default function AujourdhuiScreen({
  m,
  visible = true,
  onOpenMuscu,
  onOpenTableau,
  onOpenRecipe,
}) {
  const t = useT();
  const p = usePersonnes();
  const { suivi, ext, modifier } = useSuivi(visible, p.personneId, p.lecture);
  const [date, setDate] = useState(() => dateDe());
  const [ajout, setAjout] = useState(false);
  const [photo, setPhoto] = useState(false);
  const { iaAutorisee, pret } = useDroitsPearlOne();
  const [brouillonPoids, setBrouillonPoids] = useState(null);
  const tabH = useContext(BottomTabBarHeightContext);
  const lang = m.lang;

  // Minuit passé pendant que l'écran était caché : la journée suit (un jour passé choisi reste affiché sinon).
  const jourVu = useRef(dateDe());
  useEffect(() => {
    if (!visible) return;
    const d = dateDe();
    if (d !== jourVu.current) {
      jourVu.current = d;
      setDate(d);
    }
  }, [visible]);
  // Poids ajusté mais pas enregistré : jamais reporté sur un autre jour.
  useEffect(() => setBrouillonPoids(null), [date]);

  // Pesée enregistrée d'elle-même 1,5 s après le dernier changement, et en quittant l'écran ou le jour affiché.
  const [saisie, setSaisie] = useState(null); // texte tapé au clavier, null = pas de saisie en cours
  const enAttente = useRef(null); // { date, kg } pas encore enregistré
  const modifierRef = useRef(modifier);
  modifierRef.current = modifier;
  const enregistrerAttente = useCallback(() => {
    const x = enAttente.current;
    enAttente.current = null;
    return x ? Promise.resolve(modifierRef.current((v) => setPoids(v, x.date, x.kg))) : null;
  }, []);
  const dateDuBrouillon = useRef(date); // jour affiché au rendu précédent
  useEffect(() => {
    const dateAvant = dateDuBrouillon.current;
    dateDuBrouillon.current = date;
    enAttente.current = peseeEnAttente(dateAvant, date, brouillonPoids);
    if (!enAttente.current) return undefined;
    const kg = brouillonPoids;
    const id = setTimeout(() => {
      // Brouillon retiré une fois la pesée écrite (aucun retour visible à l'ancienne valeur).
      const p = enregistrerAttente();
      if (p) p.finally(() => setBrouillonPoids((b) => (b === kg ? null : b)));
    }, 1500);
    return () => clearTimeout(id);
  }, [brouillonPoids, date, enregistrerAttente]);
  useEffect(() => {
    if (!visible) enregistrerAttente();
  }, [visible, enregistrerAttente]);
  useEffect(() => () => enregistrerAttente(), [enregistrerAttente]);
  const changerJour = (d) => {
    enregistrerAttente();
    setSaisie(null);
    setDate(d);
  };

  const recetteDe = useCallback(
    (id) => (m.recipeById && typeof m.recipeById.get === 'function' ? m.recipeById.get(id) : null),
    [m.recipeById]
  );
  const opts = useMemo(
    () => ({ muscu: ext.muscu, log: ext.log, sante: ext.sante, plan: m.plan, recetteDe }),
    [ext, m.plan, recetteDe]
  );
  const ctx = useMemo(() => contexteJour(suivi, date, opts), [suivi, date, opts]);
  const { jour, objectifs, entrainement, prevus, acc } = ctx;
  const tot = useMemo(() => totauxJour(jour), [jour]);
  const serie = useMemo(
    () => serieJours((d) => contexteJour(suivi, d, opts).acc.reussi, date, 120),
    [suivi, date, opts]
  );

  // 7 jours de série réussie (serieJours) : avis sur le store proposé, au plus une fois tous les 120 jours
  // (services/avisStore.js), pour la personne principale et sur la journée en cours seulement.
  const surAujourdhui = date === dateDe();
  useEffect(() => {
    if (!visible || p.personneId || p.lecture || !surAujourdhui || serie < 7) return undefined;
    const id = setTimeout(() => demanderAvisApresMoment({ moment: 'serie', serie }).catch(() => {}), 2500);
    return () => clearTimeout(id);
  }, [visible, p.personneId, p.lecture, surAujourdhui, serie]);

  // Objectif du jour atteint (3 coches sur 4) : partage proposé une seule fois pour ce jour, jamais sur un autre jour.
  const offerGoal = useProposal(`suivi-jour:${date}`, !!acc.reussi && date === dateDe());

  const poidsRef = useMemo(() => {
    const fiche = ext.muscu;
    return dernierPoids(suivi, date, ext, fiche && fiche.weightKg ? fiche.weightKg : 70);
  }, [suivi, date, ext]);
  const poidsAffiche =
    brouillonPoids !== null ? brouillonPoids : jour.poids !== undefined ? jour.poids : poidsRef;
  const peseeFaite = jour.poids !== undefined && brouillonPoids === null;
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
    modifier((s) => setPoids(s, date, kg));
  };
  const taperPoids = (txt) => {
    setSaisie(txt);
    const kg = lirePoidsSaisi(txt);
    if (kg !== null) setBrouillonPoids(kg);
  };

  // Accompagnement compris, comme la case « Mangé » de la carte du repas (même entrée enregistrée).
  const accompagnement = (meal) => (m.recipeById ? mealSide(meal, m.recipeById) : null);
  const basculer = (meal) => {
    const r = recetteDe(meal.recipeId);
    const titre = m.texts ? m.texts.recipeTitle(meal.recipeId) : '';
    // Repas coché mangé : tapotement léger ; décoché : retour de sélection.
    if (repasMange(suivi, date, `menu:${meal.key}`, meal.recipeId)) selection();
    else leger();
    modifier((s) => basculerRepas(s, date, repasDuPlan(meal, r, titre, accompagnement(meal))));
  };

  const libres = jour.repas.filter((r) => r.source === 'libre');
  const hier = useMemo(() => libresDeLaVeille(suivi, date), [suivi, date]);
  const manges = prevus.filter((x) => repasMange(suivi, date, `menu:${x.key}`, x.recipeId)).length;
  const fiche = ext.muscu;
  const minutesSeance = fiche && fiche.trainMin ? fiche.trainMin : 45;
  const estAujourdhui = date === dateDe();

  return (
    <ScrollView
      style={s.fill}
      contentContainerStyle={[s.page, { paddingBottom: Math.max(60, (tabH || 0) + 24) }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <SelecteurPersonne p={p} />
      <AvisLecture p={p} />

      {/* Jour affiché : aujourd'hui par défaut, jours passés pour compléter un oubli. */}
      <View style={s.tete}>
        <Rond
          icone="chevron-back"
          label={t('suivi.jourPrecedent')}
          onPress={() => changerJour(decaler(date, -1))}
        />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.grandTitre}>
            {estAujourdhui ? t('suivi.aujourdhui') : t('suivi.ceJourLa')}
          </Text>
          <Text style={s.date}>
            {new Date(`${date}T12:00:00`).toLocaleDateString(lang || 'fr', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </Text>
        </View>
        <Rond
          icone="chevron-forward"
          label={t('suivi.jourSuivant')}
          onPress={() => changerJour(decaler(date, 1))}
          disabled={estAujourdhui}
        />
      </View>

      {/* Poids */}
      <Carte>
        <Etiquette>
          {p.principale ? t('suivi.poids') : t('personnes.poidsDe', { prenom: p.prenom })}
        </Etiquette>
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
          <Bouton
            label={t('suivi.enregistrerPoids')}
            onPress={enregistrerPoids}
            style={{ marginTop: ESPACE.m }}
          />
        )}
      </Carte>

      {/* Eau, nuit */}
      <View style={s.duo}>
        <Carte style={s.demi}>
          <Etiquette>{t('suivi.eau')}</Etiquette>
          <Text style={s.valeurPetite}>{t('suivi.verres', { count: jour.eau, n: jour.eau })}</Text>
          <TexteEquilibre style={s.aide}>{t('suivi.objectifVerres', { n: objectifs.eauVerres })}</TexteEquilibre>
          <View style={[s.ligne, { marginTop: ESPACE.m }]}>
            <Rond
              icone="remove"
              label={t('suivi.moinsVerre')}
              disabled={jour.eau <= 0}
              onPress={() => modifier((x) => addEau(x, date, -1, jour.eau))}
            />
            <Rond
              icone="add"
              label={t('suivi.plusVerre')}
              onPress={() => modifier((x) => addEau(x, date, 1, jour.eau))}
            />
          </View>
        </Carte>
        <Carte style={s.demi}>
          <Etiquette>{t('suivi.nuit')}</Etiquette>
          <Text style={s.valeurPetite}>{heures(sommeil, t)}</Text>
          <TexteEquilibre style={s.aide}>
            {jour.sommeilH !== undefined ? t('suivi.nuitNotee') : t('suivi.nuitParDefaut')}
          </TexteEquilibre>
          <View style={[s.ligne, { marginTop: ESPACE.m }]}>
            <Rond
              icone="remove"
              label={t('suivi.moinsDemiHeure')}
              disabled={sommeil <= 0}
              onPress={() => modifier((x) => setSommeil(x, date, sommeil - 0.5))}
            />
            <Rond
              icone="add"
              label={t('suivi.plusDemiHeure')}
              onPress={() => modifier((x) => setSommeil(x, date, sommeil + 0.5))}
            />
          </View>
        </Carte>
      </View>

      {/* Montre et balance (santé connectée, lecture seule) : seulement les valeurs reçues ce jour-là */}
      {lignesMontre.length ? (
        <Carte>
          <Etiquette>{t('suivi.montre')}</Etiquette>
          {lignesMontre.map(([k, v]) => (
            <View key={k} style={s.ligneJour}>
              <Text style={s.ligneNom} numberOfLines={1}>{t(`suivi.g_${k}`)}</Text>
              <Text style={s.ligneVal} numberOfLines={1}>{v}</Text>
            </View>
          ))}
        </Carte>
      ) : null}

      {/* Humeur */}
      <Carte>
        <Etiquette>{t('suivi.humeur')}</Etiquette>
        <View style={s.visages}>
          {[1, 2, 3, 4, 5].map((n) => (
            <TouchableOpacity
              key={n}
              onPress={() => modifier((x) => setHumeur(x, date, jour.humeur === n ? null : n))}
              accessibilityRole="button"
              accessibilityState={{ selected: jour.humeur === n }}
              accessibilityLabel={t(`suivi.humeur${n}`)}
            >
              <Visage n={n} on={jour.humeur === n} taille={44} />
            </TouchableOpacity>
          ))}
        </View>
      </Carte>

      {/* Énergie du jour */}
      <Carte>
        <Etiquette>{t('suivi.energie')}</Etiquette>
        <Text style={s.valeur}>
          {t('suivi.kcalSur', { mange: tot.kcal, vise: objectifs.kcal })}
        </Text>
        <View style={{ marginTop: ESPACE.m, flexDirection: 'row' }}>
          <BarreFine valeur={tot.kcal} max={objectifs.kcal} hauteur={6} />
        </View>
        {[
          ['proteines', tot.prot, objectifs.prot],
          ['glucides', tot.gluc, objectifs.gluc],
          ['lipides', tot.lip, objectifs.lip],
        ].map(([cle, g, vise]) => (
          <View key={cle} style={s.macro}>
            <Text style={s.macroNom} numberOfLines={1}>{t(`suivi.${cle}`)}</Text>
            <BarreFine valeur={g} max={vise || Math.max(g, 1)} couleur={C.muted} />
            <Text style={s.macroVal} numberOfLines={1}>
              {vise
                ? t('suivi.gSur', { g: Math.round(g), vise })
                : t('suivi.g', { g: Math.round(g) })}
            </Text>
          </View>
        ))}
        {tot.n > 0 ? <TexteEquilibre style={s.note}>{t('suivi.estimation')}</TexteEquilibre> : null}
      </Carte>

      {/* Repas du jour */}
      <Carte>
        <Titre>{t('suivi.repasDuJour')}</Titre>
        {prevus.length === 0 ? <TexteEquilibre style={s.aide}>{t('suivi.aucunRepasPrevu')}</TexteEquilibre> : null}
        {prevus.map((meal) => {
          const on = repasMange(suivi, date, `menu:${meal.key}`, meal.recipeId);
          const r = recetteDe(meal.recipeId);
          const side = accompagnement(meal);
          return (
            <View key={meal.key} style={s.repas}>
              <Coche on={on} onPress={() => basculer(meal)} label={t('suivi.mange')} />
              <TouchableOpacity
                style={{ flex: 1, marginLeft: 12 }}
                onPress={() => onOpenRecipe && onOpenRecipe(meal.recipeId, meal.key)}
                accessibilityRole="button"
              >
                <Text style={s.repasCreneau}>{t(`slot.${meal.slot}`)}</Text>
                <Text style={[s.repasTitre, on && s.repasFait]} numberOfLines={2}>
                  {m.texts ? m.texts.recipeTitle(meal.recipeId) : ''}
                </Text>
              </TouchableOpacity>
              <Text style={s.repasKcal} numberOfLines={1}>
                {t('suivi.kcalN', {
                  n: Math.round((Number(r && r.kcal) || 0) + (Number(side && side.kcal) || 0)),
                })}
              </Text>
            </View>
          );
        })}
        {libres.map((r) => (
          <View key={r.id} style={s.repas}>
            <Coche on />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={s.repasCreneau}>{t('suivi.ajoute')}</Text>
              <Text style={s.repasTitre} numberOfLines={2}>
                {r.titre || t('suivi.repasLibre')}
              </Text>
            </View>
            <Text style={s.repasKcal} numberOfLines={1}>{t('suivi.kcalN', { n: r.kcal })}</Text>
            <TouchableOpacity
              onPress={() => modifier((x) => retirerRepas(x, date, r.id))}
              accessibilityRole="button"
              accessibilityLabel={t('suivi.retirer')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{ marginLeft: ESPACE.m }}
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
            onPress={() =>
              modifier((x) =>
                toutLePlanMange(
                  x,
                  date,
                  prevus.map((meal) =>
                    repasDuPlan(
                      meal,
                      recetteDe(meal.recipeId),
                      m.texts ? m.texts.recipeTitle(meal.recipeId) : '',
                      accompagnement(meal)
                    )
                  )
                )
              )
            }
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
              onPress={() => modifier((x) => commeHier(x, date))}
              style={{ marginTop: ESPACE.m, marginRight: ESPACE.m }}
            />
          ) : null}
          <Bouton
            blanc
            petit
            icone="add"
            label={t('suivi.ajouterRepas')}
            onPress={() => setAjout(true)}
            style={{ marginTop: ESPACE.m, marginRight: ESPACE.m }}
          />
          <Bouton
            blanc
            petit
            icone="camera-outline"
            label={t('photo.repasBouton')}
            onPress={() => setPhoto(true)}
            style={{ marginTop: 12 }}
          />
        </View>
      </Carte>

      {/* Séance du jour */}
      <Carte>
        <Titre>
          {p.principale ? t('suivi.seanceDuJour') : t('personnes.seanceDe', { prenom: p.prenom })}
        </Titre>
        {jour.seance.faite ? (
          <View style={s.fait}>
            <Ionicons name="checkmark-circle" size={16} color={C.terraDark} />
            <TexteEquilibre style={s.faitTxt}>
              {jour.seance.minutes
                ? t('suivi.seanceFaiteMin', { n: jour.seance.minutes })
                : t('suivi.seanceFaite')}
            </TexteEquilibre>
          </View>
        ) : (
          <TexteEquilibre style={s.aide}>{entrainement ? t('suivi.seancePrevue') : t('suivi.repos')}</TexteEquilibre>
        )}
        <View style={s.boutons}>
          {jour.seance.source !== 'muscu' ? (
            <Bouton
              petit
              blanc={!entrainement || jour.seance.faite}
              label={jour.seance.faite ? t('suivi.annulerSeance') : t('suivi.marquerSeance')}
              onPress={() =>
                modifier((x) =>
                  setSeance(
                    x,
                    date,
                    jour.seance.faite ? null : { faite: true, minutes: minutesSeance }
                  )
                )
              }
              style={{ marginRight: ESPACE.m, marginTop: ESPACE.m }}
            />
          ) : null}
          {onOpenMuscu && fiche ? (
            <Bouton
              petit
              blanc
              icone="barbell-outline"
              label={t('suivi.ouvrirSeance')}
              onPress={onOpenMuscu}
              style={{ marginTop: ESPACE.m }}
            />
          ) : null}
        </View>
      </Carte>

      {/* Ce qui a été accompli */}
      <Carte>
        <Titre>{t('suivi.accompli')}</Titre>
        {acc.items.map((it) => (
          <View key={it.cle} style={s.acc}>
            <Coche on={it.ok} taille={22} />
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
              signature: t('share.signature'),
            })}
            style={{ marginTop: 12 }}
          />
        ) : null}
      </Carte>

      {onOpenTableau ? (
        <Bouton
          icone="stats-chart-outline"
          label={t('suivi.voirTableau')}
          onPress={onOpenTableau}
        />
      ) : null}

      <AjoutRepas
        visible={ajout}
        m={m}
        onClose={() => setAjout(false)}
        onAjouter={(r) => modifier((x) => ajouterRepas(x, date, r))}
      />
      <RepasPhoto
        visible={photo}
        onClose={() => setPhoto(false)}
        langue={lang}
        membre={iaAutorisee && pret}
        onAjouter={(r) => modifier((x) => ajouterRepas(x, date, r))}
        onSaisieManuelle={() => setAjout(true)}
      />
    </ScrollView>
  );
}

const s = creerStyles(() => ({
  fill: { flex: 1 },
  page: { paddingHorizontal: TAILLES.marge, paddingTop: 16 },
  tete: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.l },
  grandTitre: { fontWeight: '800', fontSize: 34, letterSpacing: -0.68, color: C.ink },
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
  note: { fontSize: 12, color: C.faint, marginTop: ESPACE.s },
  fait: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  faitTxt: { fontSize: 14, color: C.muted, marginLeft: ESPACE.s },
  duo: { flexDirection: 'row', marginHorizontal: -6 },
  demi: { flex: 1, marginHorizontal: 6 },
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
  repasCreneau: { fontSize: 12, color: C.faint, marginBottom: 2 },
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
}));
