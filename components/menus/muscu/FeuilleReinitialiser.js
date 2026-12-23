// Fenêtre « Réinitialiser » (demande du user du 23/12) : on choisit d'abord quoi (aujourd'hui, cette semaine, ce
// mois, cette année, tout, ou le programme seulement), puis on voit exactement ce qui sera perdu et on confirme.
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, RAYON, ESPACE, TAILLES, TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { A, BlackButton, MAX_FONT, Sheet } from './kit';
import { PORTEES, bornes, pertes } from '../../../lib/menus/reinitPeriode';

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

function Choix({ titre, sous, danger, inactif, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={inactif}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`${titre}, ${sous}`}
      accessibilityState={{ disabled: !!inactif }}
      style={[s.choix, inactif && s.inactif]}
    >
      <View style={s.choixTextes}>
        <Text style={[s.choixTitre, danger && s.danger]} maxFontSizeMultiplier={MAX_FONT}>
          {titre}
        </Text>
        <Text style={s.choixSous} maxFontSizeMultiplier={MAX_FONT} numberOfLines={2}>
          {sous}
        </Text>
      </View>
      {inactif ? null : <Ionicons name="chevron-forward" size={18} color={A.faint} />}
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
  today,
  donnees,
  santeLue,
  autrePersonne,
  onPeriode,
  onTout,
  onProgramme,
}) {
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

  const resume = (l) =>
    l.length
      ? l
          .map((x) =>
            x.cle === 'seances' ? t('suivi.seancesN', { count: x.n, n: x.n }) : nomPerte(t, x.cle)
          )
          .join(' · ')
      : t('muscu.rz_rien');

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
                    {x.cle === 'seances' ? x.n : t('muscu.rz_jours', { count: x.n })}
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
        <View style={s.carte}>
          {lignes.map((x, i) => (
            <View key={x.portee} style={i > 0 && s.filet}>
              <Choix
                titre={t(TITRES[x.portee])}
                sous={resume(x.pertes)}
                inactif={!x.pertes.length}
                onPress={() => setChoisi(x.portee)}
              />
            </View>
          ))}
          <View style={s.filet}>
            <Choix
              titre={t('muscu.rz_programme')}
              sous={t('muscu.rz_programmeSous')}
              onPress={() => {
                onClose();
                onProgramme();
              }}
            />
          </View>
          <View style={s.filet}>
            <Choix
              danger
              titre={t('muscu.rz_tout')}
              sous={t('muscu.rz_toutSous')}
              onPress={() => setChoisi('tout')}
            />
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
  choixTextes: { flex: 1, minWidth: 0, marginRight: ESPACE.s },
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
