// Segment « Aujourd'hui » de Menus : poids, eau, nuit, humeur, énergie du jour, repas du plan à cocher,
// repas libres, séance du jour et « Ce qui a été accompli » avec la série de jours réussis.
// Données : lib/menus/suivi.js (MENUS_SUIVI), Muscu et plan de la semaine en lecture.
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { Ionicons } from '../../ui/IoniconsSens';
import { useTranslation } from 'react-i18next';
import useT from '../useT';
import ShareLink from '../ShareLink';
import useProposal from '../useProposal';
import { progressShareText } from '../../../lib/menus/partage';
import useSuivi from './useSuivi';
import AjoutRepas from './AjoutRepas';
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
  defaultSuivi,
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
} from '../../../lib/menus/suivi';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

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
  // Écran empilé (onglet Muscu, « Voir tout mon suivi ») : flèche retour en haut.
  onClose,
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

  const recetteDe = useCallback(
    (id) => (m.recipeById && typeof m.recipeById.get === 'function' ? m.recipeById.get(id) : null),
    [m.recipeById]
  );
  const opts = useMemo(
    () => ({ muscu: ext.muscu, log: ext.log, plan: m.plan, recetteDe }),
    [ext, m.plan, recetteDe]
  );
  const ctx = useMemo(() => contexteJour(suivi, date, opts), [suivi, date, opts]);
  const { jour, objectifs, entrainement, prevus, acc } = ctx;
  const tot = useMemo(() => totauxJour(jour), [jour]);
  const serie = useMemo(
    () => serieJours((d) => contexteJour(suivi, d, opts).acc.reussi, date, 120),
    [suivi, date, opts]
  );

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

  const changerPoids = (d) =>
    setBrouillonPoids(
      Math.max(
        20,
        Math.round(((brouillonPoids !== null ? brouillonPoids : poidsAffiche) + d) * 10) / 10
      )
    );
  const enregistrerPoids = () => {
    const kg = poidsAffiche;
    setBrouillonPoids(null);
    modifier((s) => setPoids(s, date, kg));
  };

  // Accompagnement compris, comme la case « Mangé » de la carte du repas (même entrée enregistrée).
  const accompagnement = (meal) => (m.recipeById ? mealSide(meal, m.recipeById) : null);
  const basculer = (meal) => {
    const r = recetteDe(meal.recipeId);
    const titre = m.texts ? m.texts.recipeTitle(meal.recipeId) : '';
    modifier((s) => basculerRepas(s, date, repasDuPlan(meal, r, titre, accompagnement(meal))));
  };

  const libres = jour.repas.filter((r) => r.source === 'libre');
  const manges = prevus.filter((x) => repasMange(suivi, date, `menu:${x.key}`, x.recipeId)).length;
  const fiche = ext.muscu;
  const minutesSeance = fiche && fiche.trainMin ? fiche.trainMin : 45;
  const estAujourdhui = date === dateDe();

  const page = (
    <ScrollView
      style={s.fill}
      contentContainerStyle={[s.page, { paddingBottom: Math.max(60, (tabH || 0) + 24) }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <SelecteurPersonne p={p} />

      {/* Jour affiché : aujourd'hui par défaut, jours passés pour compléter un oubli. */}
      <View style={s.tete}>
        <Rond
          icone="chevron-back"
          label={t('suivi.jourPrecedent')}
          onPress={() => setDate(decaler(date, -1))}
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
          onPress={() => setDate(decaler(date, 1))}
          disabled={estAujourdhui}
        />
      </View>

      {/* Poids */}
      <Carte>
        <Etiquette>
          {p.principale ? t('suivi.poids') : t('personnes.poidsDe', { prenom: p.prenom })}
        </Etiquette>
        <View style={s.ligne}>
          <Rond icone="remove" label={t('suivi.moins')} onPress={() => changerPoids(-0.1)} />
          <Text style={s.valeur} numberOfLines={1} accessibilityLiveRegion="polite">
            {t('suivi.kg', { n: fmt1(poidsAffiche, lang) })}
          </Text>
          <Rond icone="add" label={t('suivi.plus')} onPress={() => changerPoids(0.1)} />
        </View>
        {peseeFaite ? (
          <View style={s.fait}>
            <Ionicons name="checkmark-circle" size={16} color={C.terraDark} />
            <TexteEquilibre style={s.faitTxt}>
              {jour.poidsSource === 'muscu' ? t('suivi.peseeMuscu') : t('suivi.peseeFaite')}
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
          <TexteEquilibre style={s.aide}>
            {t('suivi.objectifVerres', { n: objectifs.eauVerres })}
          </TexteEquilibre>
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
        {tot.n > 0 ? <TexteEquilibre style={s.note}>{t('suivi.estimation')}</TexteEquilibre> : null}
      </Carte>

      {/* Repas du jour */}
      <Carte>
        <Titre>{t('suivi.repasDuJour')}</Titre>
        {prevus.length === 0 ? (
          <TexteEquilibre style={s.aide}>{t('suivi.aucunRepasPrevu')}</TexteEquilibre>
        ) : null}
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
            <Text style={s.repasKcal} numberOfLines={1}>
              {t('suivi.kcalN', { n: r.kcal })}
            </Text>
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
        <View style={s.boutons}>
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
          <TexteEquilibre style={s.aide}>
            {entrainement ? t('suivi.seancePrevue') : t('suivi.repos')}
          </TexteEquilibre>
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
  if (!onClose) return page;
  return (
    <View style={s.fill}>
      <View style={s.barreRetour}>
        <TouchableOpacity
          onPress={onClose}
          style={s.retour}
          accessibilityRole="button"
          accessibilityLabel={t('suivi.retour')}
        >
          <Ionicons name="chevron-back" size={24} color={C.ink} />
        </TouchableOpacity>
      </View>
      {page}
    </View>
  );
}

/**
 * Carte repliable « Mon suivi du jour » de l'onglet Muscu (volet Aujourd'hui) : humeur, nuit, énergie, repas
 * du jour à cocher, ajout d'un repas (saisie ou photo), séance notée à la main, ce qui a été accompli et la
 * série. Mêmes données et mêmes écritures que l'écran Aujourd'hui (MENUS_SUIVI) ; le poids et l'eau sont
 * dans Muscu (Progrès, carte Eau). L'état (suivi, ext, modifier) vient du parent (useSuivi), rien n'est relu ici.
 * date : 'AAAA-MM-JJ' (jamais un jour à venir). onOpenTableau : graphiques (volet Progrès).
 */
export function SuiviDuJour({ m, date, suivi, ext, modifier, onOpenRecipe, onOpenTableau }) {
  const t = useT();
  // Libellé de la photo du repas : clé hors du namespace « menus » (photo.repasBouton).
  const { t: tRacine } = useTranslation();
  const [ouvert, setOuvert] = useState(false);
  const [ajout, setAjout] = useState(false);
  const [photo, setPhoto] = useState(false);
  const { iaAutorisee, pret } = useDroitsPearlOne();
  const menus = m || {};
  const lang = menus.lang;
  const jourVu = date || dateDe();
  const suiviSur = suivi || defaultSuiviVide;
  const extSur = ext || EXT_VIDE;
  const ecrire = useCallback(
    (fn) => (typeof modifier === 'function' ? modifier(fn) : Promise.resolve(null)),
    [modifier]
  );

  const recetteDe = useCallback(
    (id) =>
      menus.recipeById && typeof menus.recipeById.get === 'function'
        ? menus.recipeById.get(id)
        : null,
    [menus.recipeById]
  );
  const opts = useMemo(
    () => ({ muscu: extSur.muscu, log: extSur.log, plan: menus.plan, recetteDe }),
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

  const sommeil = jour.sommeilH !== undefined ? jour.sommeilH : SOMMEIL_DEFAUT;
  const accompagnement = (meal) => (menus.recipeById ? mealSide(meal, menus.recipeById) : null);
  const basculer = (meal) => {
    const r = recetteDe(meal.recipeId);
    const titre = menus.texts ? menus.texts.recipeTitle(meal.recipeId) : '';
    ecrire((x) => basculerRepas(x, jourVu, repasDuPlan(meal, r, titre, accompagnement(meal))));
  };
  const libres = jour.repas.filter((r) => r.source === 'libre');
  const manges = prevus.filter((x) =>
    repasMange(suiviSur, jourVu, `menu:${x.key}`, x.recipeId)
  ).length;
  const fiche = extSur.muscu;
  const minutesSeance = fiche && fiche.trainMin ? fiche.trainMin : 45;

  return (
    <Carte style={s.sdjCarte}>
      <TouchableOpacity
        onPress={() => setOuvert((v) => !v)}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityState={{ expanded: ouvert }}
        style={s.sdjTete}
      >
        <View style={{ flex: 1 }}>
          <Titre style={{ marginBottom: 0 }}>
            {t('suivi.monSuiviDuJour', 'Mon suivi du jour')}
          </Titre>
          <Text style={s.aide} numberOfLines={1}>
            {t('suivi.kcalSur', { mange: tot.kcal, vise: objectifs.kcal })}
            {prevus.length ? ` · ${t('suivi.accRepas', { x: manges, y: prevus.length })}` : ''}
          </Text>
        </View>
        <Ionicons name={ouvert ? 'chevron-up' : 'chevron-down'} size={20} color={C.muted} />
      </TouchableOpacity>

      {ouvert ? (
        <View>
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
            <View style={{ flexDirection: 'row' }}>
              <BarreFine valeur={tot.kcal} max={objectifs.kcal} hauteur={6} />
            </View>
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
          </View>

          <View style={s.sdjBloc}>
            <Etiquette>{t('suivi.repasDuJour')}</Etiquette>
            {prevus.length === 0 ? (
              <TexteEquilibre style={s.aide}>{t('suivi.aucunRepasPrevu')}</TexteEquilibre>
            ) : null}
            {prevus.map((meal) => {
              const on = repasMange(suiviSur, jourVu, `menu:${meal.key}`, meal.recipeId);
              const r = recetteDe(meal.recipeId);
              const side = accompagnement(meal);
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
                      n: Math.round((Number(r && r.kcal) || 0) + (Number(side && side.kcal) || 0)),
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
                    {r.titre || t('suivi.repasLibre')}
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
            <View style={s.boutons}>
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
    </Carte>
  );
}

const EXT_VIDE = { muscu: null, log: [] };
const defaultSuiviVide = defaultSuivi();

const s = creerStyles(() => ({
  fill: { flex: 1 },
  page: { paddingHorizontal: TAILLES.marge, paddingTop: 16 },
  tete: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.l },
  // Flèche retour de l'écran empilé : même place que celle du tableau de suivi.
  barreRetour: { paddingHorizontal: TAILLES.marge - 6, paddingTop: ESPACE.s },
  retour: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  valeurPetite: { fontWeight: '700', fontSize: 22, color: C.ink },
  aide: { fontSize: 13, color: C.muted, marginTop: 2 },
  note: { fontSize: 12, color: C.faint, marginTop: ESPACE.s },
  fait: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  faitTxt: { fontSize: 14, color: C.muted, marginLeft: ESPACE.s },
  duo: { flexDirection: 'row', marginHorizontal: -6 },
  demi: { flex: 1, marginHorizontal: 6 },
  visages: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  macro: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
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
  sdjCarte: { marginTop: ESPACE.m },
  sdjTete: { flexDirection: 'row', alignItems: 'center' },
  sdjEtiquette: { marginTop: ESPACE.l },
  sdjBloc: {
    marginTop: ESPACE.l,
    paddingTop: ESPACE.l,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
  },
}));
