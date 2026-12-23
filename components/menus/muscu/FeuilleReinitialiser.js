// Fenêtre « Réinitialiser » (demande du user du 23/12). Une période (jour, semaine, mois, année) avec ses dates et ce
// qu'elle contient, puis à part le programme seul et « tout ». Chaque effacement montre les pertes et se confirme.
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, RAYON, ESPACE, TAILLES, TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { A, BlackButton, MAX_FONT, Sheet } from './kit';
import { Segments } from '../suivi/kit';
import { tailleQuiTient } from '../../../lib/menus/tailleTexte';
import { PORTEES, bornes, datesPeriode, pertes } from '../../../lib/menus/reinitPeriode';

const ICONES = {
  seances: 'barbell-outline',
  poids: 'scale-outline',
  eau: 'water-outline',
  sommeil: 'moon-outline',
  kcal: 'restaurant-outline',
  humeur: 'happy-outline',
  programme: 'calendar-outline',
  photos: 'images-outline',
};
// Tuiles toujours dans le même ordre : rien ne bouge quand on change de période.
const TUILES = ['seances', 'poids', 'eau', 'sommeil', 'kcal', 'humeur'];
const TITRES = {
  jour: 'muscu.v2_today',
  semaine: 'muscu.td_week',
  mois: 'muscu.rz_mois',
  annee: 'muscu.rz_annee',
  tout: 'muscu.rz_tout',
};
const TOUTES = { debut: '0000-01-01', fin: '9999-12-31' };

const nomPerte = (t, cle) => {
  if (cle === 'humeur') return t('suivi.humeur');
  if (cle === 'programme') return t('muscu.rz_programmeReglages');
  if (cle === 'photos') return t('muscu.rz_photosMesures');
  return t(`suivi.g_${cle}`);
};

const majuscule = (x, lang) => (x ? x.charAt(0).toLocaleUpperCase(lang || undefined) + x.slice(1) : '');

const VUES = { jour: 'suivi.vueJour', semaine: 'suivi.vueSemaine', mois: 'suivi.vueMois', annee: 'suivi.vueAnnee' };

function Choix({ icone, titre, sous, danger, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`${titre}, ${sous}`}
      style={s.choix}
    >
      <View style={[s.pastille, danger && s.pastilleDanger]}>
        <Ionicons name={icone} size={20} color={danger ? MARCHE.danger : A.ink} />
      </View>
      <View style={s.choixTextes}>
        <Text style={[s.choixTitre, danger && s.danger]} maxFontSizeMultiplier={MAX_FONT}>
          {titre}
        </Text>
        <Text style={s.choixSous} maxFontSizeMultiplier={MAX_FONT} numberOfLines={2}>
          {sous}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={A.faint} />
    </TouchableOpacity>
  );
}

/**
 * donnees = { suivi, log, fiche, active } ; santeLue : une montre ou un téléphone fournit aussi des mesures ;
 * autrePersonne : « Tout » arrête aussi de la suivre. onPeriode({ debut, fin, annee }) et onTout() rendent une
 * promesse (false = échec) ; onProgramme() repose les questions, sans rien effacer avant la fin.
 */
export default function FeuilleReinitialiser({
  visible,
  onClose,
  t,
  lang,
  today,
  donnees,
  santeLue,
  autrePersonne,
  onPeriode,
  onTout,
  onProgramme,
}) {
  const [periode, setPeriode] = useState('jour');
  const [choisi, setChoisi] = useState(null);
  const [enCours, setEnCours] = useState(false);

  const lignes = useMemo(
    () =>
      visible
        ? PORTEES.map((portee) => {
            const b = bornes(portee, today);
            return { portee, bornes: b, pertes: pertes(donnees, b) };
          })
        : [],
    [visible, today, donnees]
  );
  const tout = useMemo(
    () =>
      visible ? [{ cle: 'programme' }, ...pertes(donnees, TOUTES), { cle: 'photos' }] : [],
    [visible, donnees]
  );

  const fermer = useCallback(() => {
    if (enCours) return;
    setChoisi(null);
    onClose();
  }, [enCours, onClose]);

  const vu =
    choisi === 'tout' ? { portee: 'tout', pertes: tout } : lignes.find((x) => x.portee === choisi);

  const confirmer = async () => {
    if (enCours || !vu) return;
    setEnCours(true);
    let ok = false;
    try {
      ok = await (vu.portee === 'tout' ? onTout() : onPeriode(vu.bornes));
    } catch {
      ok = false;
    }
    setEnCours(false);
    if (ok === false) {
      Alert.alert(t('personnes.reinitErreur'));
      return;
    }
    setChoisi(null);
    onClose();
  };

  const vueP = lignes.find((x) => x.portee === periode);
  const vide = !vueP || !vueP.pertes.length;
  const compte = (x) => (x.cle === 'seances' ? String(x.n) : t('muscu.rz_jours', { count: x.n }));
  const dates = vueP ? majuscule(datesPeriode(periode, vueP.bornes, lang), lang) : '';

  return (
    <Sheet
      visible={visible}
      onClose={fermer}
      entiere
      title={vu ? t(TITRES[vu.portee]) : t('muscu.pr_enCoursReset')}
      footer={
        vu ? (
          <View>
            <TouchableOpacity
              onPress={confirmer}
              disabled={enCours}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={t('muscu.rz_oui')}
              accessibilityState={{ disabled: enCours, busy: enCours }}
              style={s.oui}
            >
              {enCours ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={s.ouiTxt} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                  {t('muscu.rz_oui')}
                </Text>
              )}
            </TouchableOpacity>
            <BlackButton
              white
              label={t('muscu.rz_non')}
              onPress={() => setChoisi(null)}
              disabled={enCours}
              style={s.non}
            />
          </View>
        ) : null
      }
    >
      {vu ? (
        <View>
          <View style={s.alerte}>
            <Ionicons name="warning-outline" size={20} color={MARCHE.danger} />
            <Text style={s.alerteTxt} maxFontSizeMultiplier={MAX_FONT}>
              {t('muscu.rz_perdre')}
            </Text>
          </View>
          <View style={s.carte}>
            {vu.pertes.map((x, i) => (
              <View key={x.cle} style={[s.perte, i > 0 && s.filet]}>
                <Ionicons name={ICONES[x.cle]} size={20} color={A.ink} />
                <Text style={s.perteNom} maxFontSizeMultiplier={MAX_FONT}>
                  {nomPerte(t, x.cle)}
                </Text>
                {x.n ? (
                  <Text style={s.perteN} maxFontSizeMultiplier={MAX_FONT}>
                    {compte(x)}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
          {vu.portee !== 'tout' ? (
            <TexteEquilibre style={s.note}>{t('muscu.rz_garde')}</TexteEquilibre>
          ) : null}
          {vu.portee === 'tout' && autrePersonne ? (
            <TexteEquilibre style={s.note}>{t('personnes.reinitNote')}</TexteEquilibre>
          ) : null}
          {santeLue ? (
            <TexteEquilibre style={s.note}>{t('muscu.rz_sante')}</TexteEquilibre>
          ) : null}
        </View>
      ) : (
        <View>
          <Segments
            valeur={periode}
            onChange={setPeriode}
            options={PORTEES.map((p) => ({ cle: p, label: t(VUES[p]) }))}
          />
          <Text
            style={[s.dates, { fontSize: tailleQuiTient(dates, 325, 22) }]}
            numberOfLines={1}
            maxFontSizeMultiplier={MAX_FONT}
          >
            {dates}
          </Text>
          <View style={s.grille}>
            {TUILES.map((cle) => {
              const x = vueP && vueP.pertes.find((p) => p.cle === cle);
              const nombre = x ? compte(x) : '0';
              const nom = cle === 'kcal' ? t('muscu.rz_repas') : nomPerte(t, cle);
              return (
                <View
                  key={cle}
                  style={[s.tuile, x && s.tuilePleine]}
                  accessible
                  accessibilityLabel={`${nomPerte(t, cle)}, ${x ? compte(x) : 0}`}
                >
                  <Ionicons name={ICONES[cle]} size={20} color={x ? MARCHE.terra : A.faint} />
                  <Text
                    style={[s.tuileN, !x && s.tuileVide, { fontSize: tailleQuiTient(nombre, 80, 20) }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_FONT}
                  >
                    {nombre}
                  </Text>
                  <Text
                    style={[s.tuileNom, { fontSize: tailleQuiTient(nom, 80, 13, 0.8) }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_FONT}
                  >
                    {nom}
                  </Text>
                </View>
              );
            })}
          </View>
          <TouchableOpacity
            onPress={() => setChoisi(periode)}
            disabled={vide}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityState={{ disabled: vide }}
            style={[s.effacer, vide && s.effacerVide]}
          >
            <Text style={[s.effacerTxt, vide && s.effacerTxtVide]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
              {vide ? t('muscu.rz_rien') : t('common.clear')}
            </Text>
          </TouchableOpacity>

          <View style={s.autres}>
            <Choix
              icone="refresh-outline"
              titre={t('muscu.rz_programme')}
              sous={t('muscu.rz_programmeSous')}
              onPress={() => {
                onClose();
                onProgramme();
              }}
            />
            <View style={s.filet}>
              <Choix
                danger
                icone="trash-outline"
                titre={t('muscu.rz_tout')}
                sous={t('muscu.rz_toutSous')}
                onPress={() => setChoisi('tout')}
              />
            </View>
          </View>
        </View>
      )}
    </Sheet>
  );
}

const s = creerStyles(() => ({
  carte: {
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: RAYON.carte,
    backgroundColor: MARCHE.card,
    paddingHorizontal: ESPACE.l,
  },
  filet: { borderTopWidth: 1, borderTopColor: MARCHE.border },
  choix: { flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingVertical: ESPACE.m },
  dates: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: A.ink, marginTop: ESPACE.l, marginBottom: ESPACE.m },
  grille: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: ESPACE.s },
  tuile: {
    width: '31.8%',
    justifyContent: 'center',
    paddingHorizontal: ESPACE.m,
    paddingVertical: 10,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.subtle,
  },
  tuilePleine: { backgroundColor: MARCHE.terraSoft },
  tuileN: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: A.ink, marginTop: ESPACE.xs, fontVariant: ['tabular-nums'] },
  tuileVide: { color: A.faint },
  tuileNom: { fontSize: 13, lineHeight: 18, color: A.muted },
  effacer: {
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: ESPACE.l,
    marginTop: ESPACE.l,
  },
  effacerVide: { backgroundColor: MARCHE.subtle },
  effacerTxt: { ...TYPO.bouton, color: '#FFFFFF' },
  effacerTxtVide: { color: A.muted },
  autres: { marginTop: ESPACE.l, borderTopWidth: 1, borderTopColor: MARCHE.border },
  pastille: {
    width: 40,
    height: 40,
    borderRadius: RAYON.puce,
    backgroundColor: MARCHE.terraSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  pastilleDanger: { backgroundColor: 'rgba(217,45,32,0.10)' },
  choixTextes: { flex: 1, minWidth: 0, marginHorizontal: ESPACE.m },
  choixTitre: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: A.ink },
  choixSous: { fontSize: 14, lineHeight: 19, color: A.muted, marginTop: 2 },
  danger: { color: MARCHE.danger },
  alerte: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.m },
  alerteTxt: { flex: 1, marginLeft: ESPACE.s, fontSize: 16, lineHeight: 21, fontWeight: '700', color: A.ink },
  perte: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: ESPACE.s },
  perteNom: { flex: 1, minWidth: 0, marginHorizontal: ESPACE.m, fontSize: 16, color: A.ink },
  perteN: { fontSize: 16, fontWeight: '700', color: A.ink, fontVariant: ['tabular-nums'] },
  note: { fontSize: 14, lineHeight: 19, color: A.muted, textAlign: 'center', marginTop: ESPACE.m },
  oui: {
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: ESPACE.l,
    marginTop: ESPACE.l,
  },
  ouiTxt: { ...TYPO.bouton, color: '#FFFFFF' },
  non: { marginTop: ESPACE.s },
}));
