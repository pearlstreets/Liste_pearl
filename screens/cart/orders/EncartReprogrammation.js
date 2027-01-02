import React from 'react';
import { Alert, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { THEME } from '../../../components/commun/theme';
import { profStyles } from '../../profile/profStyles';
import { choisirReprogrammation, lireReprogrammation } from '../../../services/actionsCommande';
import { libelleJourLong } from '../parcours/logique';
import { BoutonAction, CarteAction, LigneAction, estPositif, montantCommande } from './ElementsAction';
import { langueApp, relireActions, useLectureReferences } from './useLectureReferences';

// Options qui demandent un jour puis un créneau.
const AVEC_CRENEAU = ['autre_horaire', 'boutique'];

const libelleJour = (iso) => {
  const [a, m, j] = String(iso || '').split('-').map(Number);
  return a && m && j ? libelleJourLong(new Date(a, m - 1, j, 12), langueApp(), String(iso)) : String(iso || '');
};

function Pastille({ libelle, active, inactive, onPress }) {
  return (
    <TouchableOpacity activeOpacity={0.85} disabled={inactive} onPress={onPress} accessibilityRole="button"
      accessibilityLabel={libelle} accessibilityState={{ selected: active, disabled: inactive }}
      style={[profStyles.selectAllPill, { marginTop: 8 }, active ? { borderColor: THEME.ink } : null]}>
      <Text style={profStyles.selectAllTxt} numberOfLines={1}>{libelle}</Text>
    </TouchableOpacity>
  );
}

export function LivraisonAReprogrammer({ reference, donnees: d, plusieurs, t, apresAction }) {
  const [choix, setChoix] = React.useState(null);
  const [jour, setJour] = React.useState(null);
  const [creneau, setCreneau] = React.useState(null);
  const [envoi, setEnvoi] = React.useState(false);
  const [finie, setFinie] = React.useState(false);
  // Verrou immédiat, de la demande de confirmation à la fin de l'envoi : un double appui n'envoie qu'un choix.
  const verrou = React.useRef(false);
  const brutes = (Array.isArray(d.options) ? d.options : []).filter((o) => o && o.choix);
  const options = [...brutes.filter((o) => o.choix !== 'annuler'), ...brutes.filter((o) => o.choix === 'annuler')];
  const option = options.find((o) => o.choix === choix) || null;
  const demandeCreneau = AVEC_CRENEAU.includes(choix);
  const jours = option && demandeCreneau && Array.isArray(option.jours)
    ? option.jours.filter((j) => j && Array.isArray(j.creneaux) && j.creneaux.length) : [];
  const jourVu = jours.find((j) => j.date === jour) || jours[0] || null;
  const creneaux = jourVu ? jourVu.creneaux.filter(Boolean) : [];
  // Seulement un créneau encore proposé (la liste a pu être relue entre-temps).
  const retenu = creneau ? creneaux.find((c) => c.start === creneau.start && c.end === creneau.end) : null;
  const complet = !!option && (!demandeCreneau || !!retenu);
  const argent = (v) => montantCommande(v, d.devise);

  const choisirOption = (cle) => {
    if (cle === choix) return;
    setChoix(cle); setJour(null); setCreneau(null);
  };

  const envoyer = async (corps) => {
    setEnvoi(true);
    const r = await choisirReprogrammation(reference, corps);
    if (r.ok) {
      setFinie(true);
      Alert.alert(t('commandeActions.choixEnregistre'), r.message);
    } else {
      // Réponse perdue ou refusée : l'état réel est relu avant de parler d'échec.
      const relue = await lireReprogrammation(reference);
      const etat = relue && relue.etat;
      const pris = !r.code && etat === 'choisie' && !!relue.choix && relue.choix.choix === corps.choix;
      if (pris) Alert.alert(t('commandeActions.choixEnregistre'), option ? option.libelle : '');
      else if (!r.code && etat === 'en_cours') Alert.alert(t('commandeActions.choixEnCours'));
      else if (!r.code && etat && etat !== 'ouverte') Alert.alert(t('commandeActions.choixImpossible'), t('commandeActions.plusEnAttente'));
      else Alert.alert(t('commandeActions.choixImpossible'), r.message || t('commandeActions.nonConfirme'));
      if (etat && etat !== 'ouverte' && etat !== 'en_cours') setFinie(true);
      if (r.code) { setCreneau(null); setJour(null); }
    }
    verrou.current = false;
    setEnvoi(false);
    relireActions();
    if (apresAction) apresAction();
  };

  const confirmer = () => {
    if (verrou.current || !complet) return;
    verrou.current = true;
    const liberer = () => { verrou.current = false; };
    if (choix === 'annuler') {
      Alert.alert(t('commandeActions.annulerTitre'), t('commandeActions.annulerMessage'), [
        { text: t('commandeActions.garder'), style: 'cancel', onPress: liberer },
        { text: t('commandeActions.ouiAnnuler'), style: 'destructive', onPress: () => envoyer({ choix }) },
      ], { cancelable: false });
      return;
    }
    const corps = demandeCreneau ? { choix, slot_start: retenu.start, slot_end: retenu.end } : { choix };
    const resume = [option.libelle, demandeCreneau ? `${libelleJour(jourVu.date)}, ${retenu.libelle}` : '', t('commandeActions.definitif')];
    Alert.alert(t('commandeActions.confirmerTitre'), resume.filter(Boolean).join('\n'), [
      { text: t('common.cancel'), style: 'cancel', onPress: liberer },
      { text: t('commandeActions.confirmerChoix'), onPress: () => envoyer(corps) },
    ], { cancelable: false });
  };

  if (finie || d.etat !== 'ouverte' || !options.length) return null;
  const sousTitre = { fontSize: 13, fontWeight: '600', color: THEME.ink, marginTop: 12 };
  return (
    <CarteAction titre={t('commandeActions.reprogTitre')} reference={plusieurs ? `#${d.order_id || reference}` : ''} message={d.message}>
      {options.map((o) => {
        const annuler = o.choix === 'annuler';
        const choisie = o.choix === choix;
        return (
          <LigneAction key={o.choix} titre={o.libelle} choisie={choisie} inactive={envoi} onPress={() => choisirOption(o.choix)}
            detail={o.description}
            note={[
              annuler ? '' : estPositif(o.frais) ? t('commandeActions.frais', { montant: argent(o.frais) }) : t('commandeActions.sansFrais'),
              estPositif(o.a_rembourser) ? t('commandeActions.rembourse', { montant: argent(o.a_rembourser) }) : '',
              o.adresse_retrait ? t('commandeActions.adresseRetrait', { adresse: o.adresse_retrait }) : '',
            ].filter(Boolean).join('\n')}>
            {choisie && demandeCreneau ? (jours.length ? (
              <View>
                <Text style={sousTitre}>{t('commandeActions.choisirJour')}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {jours.map((j) => (
                    <Pastille key={j.date} libelle={libelleJour(j.date)} active={j === jourVu} inactive={envoi}
                      onPress={() => { setJour(j.date); setCreneau(null); }} />
                  ))}
                </ScrollView>
                <Text style={sousTitre}>{t('commandeActions.choisirCreneau')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {creneaux.map((c) => (
                    <Pastille key={c.start} libelle={c.libelle} active={c === retenu} inactive={envoi} onPress={() => setCreneau(c)} />
                  ))}
                </View>
              </View>
            ) : <Text style={{ fontSize: 14, color: THEME.muted, marginTop: 8 }}>{t('commandeActions.aucunCreneau')}</Text>) : null}
          </LigneAction>
        );
      })}
      <BoutonAction libelle={t('commandeActions.confirmerChoix')} occupe={envoi} inactif={!complet} onPress={confirmer} />
    </CarteAction>
  );
}

/** Livraisons à reprogrammer de la commande. Rien tant que le serveur n'en annonce pas. */
export default function EncartReprogrammation({ order, statuts, t, apresAction }) {
  const lus = useLectureReferences(order, statuts, lireReprogrammation).filter(({ donnees }) => donnees.etat === 'ouverte');
  return lus.map(({ ref, donnees }) => (
    <LivraisonAReprogrammer key={`${ref}-${donnees.expire_at || ''}`} reference={ref} donnees={donnees} plusieurs={lus.length > 1} t={t} apresAction={apresAction} />
  ));
}
