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

  return (
    <Sheet
      visible={visible}
      onClose={fermer}
      title={vu ? t(TITRES[vu.portee]) : t('muscu.rz_titre')}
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
          <View style={[s.carte, s.periode]}>
            <Segments
              valeur={periode}
              onChange={setPeriode}
              options={PORTEES.map((p) => ({ cle: p, label: t(VUES[p]) }))}
            />
            <Text style={s.dates} maxFontSizeMultiplier={MAX_FONT}>
              {vueP ? datesPeriode(periode, vueP.bornes, lang) : ''}
            </Text>
            <View style={s.contenu}>
              {vide ? (
                <Text style={s.rien} maxFontSizeMultiplier={MAX_FONT}>
                  {t('muscu.rz_rien')}
                </Text>
              ) : (
                vueP.pertes.map((x) => (
                  <View key={x.cle} style={s.puce}>
                    <Ionicons name={ICONES[x.cle]} size={16} color={A.ink} />
                    <Text style={s.puceTxt} maxFontSizeMultiplier={MAX_FONT}>
                      {`${nomPerte(t, x.cle)} · ${compte(x)}`}
                    </Text>
                  </View>
                ))
              )}
            </View>
            <TouchableOpacity
              onPress={() => setChoisi(periode)}
              disabled={vide}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{ disabled: vide }}
              style={[s.effacer, vide && s.inactif]}
            >
              <Text style={s.effacerTxt} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                {t('common.clear')}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={s.carte}>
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
  inactif: { opacity: 0.45 },
  periode: { paddingVertical: ESPACE.l, marginBottom: ESPACE.m },
  dates: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: A.ink, marginTop: ESPACE.l },
  // Hauteur de deux rangées : la fenêtre ne saute pas quand on change de période.
  contenu: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    gap: ESPACE.s,
    minHeight: 80,
    marginTop: ESPACE.s,
  },
  rien: { fontSize: 15, lineHeight: 20, color: A.muted },
  puce: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    backgroundColor: MARCHE.subtle,
  },
  puceTxt: { flexShrink: 1, marginLeft: ESPACE.s, fontSize: 15, lineHeight: 20, fontWeight: '600', color: A.ink },
  effacer: {
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    borderWidth: 1.5,
    borderColor: MARCHE.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: ESPACE.l,
    marginTop: ESPACE.l,
  },
  effacerTxt: { ...TYPO.bouton, color: MARCHE.danger },
  pastille: {
    width: 40,
    height: 40,
    borderRadius: RAYON.puce,
    backgroundColor: MARCHE.terraSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  pastilleDanger: { backgroundColor: MARCHE.subtle },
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
