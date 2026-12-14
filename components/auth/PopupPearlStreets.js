// Pop-up « Continuer avec Pearl Streets », proposée aux personnes non
// connectées au premier lancement (puis une seule fois de plus, voir
// lib/popupPearlStreets.js). Même logo, même bouton et mêmes textes que la
// page de connexion. Le bouton ouvre l'app Pearl Streets (ou propose de
// l'installer) ; « ou avec votre e-mail » ouvre la page de connexion ;
// « Plus tard » ferme, l'app reste utilisable.
import React from 'react';
import { View, Text, TouchableOpacity, Image, Modal } from 'react-native';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { THEME } from '../commun/theme';
import { TAILLES, RAYON } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import BoutonPearlStreets from './BoutonPearlStreets';
import { connexionPearlStreetsDisponible } from '../../services/connexionPearlStreets';
import { CLE_POPUP_PS, lireEtat, doitAfficher, apresAffichage } from '../../lib/popupPearlStreets';

export default function PopupPearlStreets({ actif, onEmail }) {
  const { t } = useTranslation();
  const [visible, setVisible] = React.useState(false);
  const decide = React.useRef(false);

  // Décidé une seule fois par lancement, dès que l'app est affichée sans compte.
  React.useEffect(() => {
    if (!actif || decide.current) return;
    decide.current = true;
    if (!connexionPearlStreetsDisponible()) return;
    (async () => {
      let etat;
      try { etat = lireEtat(await AsyncStorage.getItem(CLE_POPUP_PS)); } catch { return; }
      if (!doitAfficher(etat)) return;
      try { await AsyncStorage.setItem(CLE_POPUP_PS, JSON.stringify(apresAffichage(etat))); } catch {}
      setVisible(true);
    })();
  }, [actif]);

  // Connectée entre-temps (retour de Pearl Streets, e-mail) : la pop-up s'en va.
  React.useEffect(() => { if (!actif) setVisible(false); }, [actif]);

  if (!visible) return null;
  const fermer = () => setVisible(false);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={fermer}>
      <View style={styles.voile}>
        <View style={styles.carte}>
          <Image source={require('../../assets/icon.png')} style={styles.logo} resizeMode="cover" />
          <Text numberOfLines={1} style={styles.titre}>Pearl List</Text>
          <TexteEquilibre style={styles.sousTitre}>
            {t('auth.pearlLoginHint', 'Connectez-vous avec votre compte Pearl Streets ou Marketplace')}
          </TexteEquilibre>
          <BoutonPearlStreets style={styles.bouton} />
          <TouchableOpacity onPress={() => { fermer(); if (onEmail) onEmail(); }} style={styles.lien} activeOpacity={0.7} accessibilityRole="button">
            <Text style={styles.lienTxt}>{t('auth.psOu', 'ou avec votre e-mail')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={fermer} style={styles.lien} activeOpacity={0.7} accessibilityRole="button" hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}>
            <Text style={styles.plusTard}>{t('shops.plusTard', 'Plus tard')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = creerStyles(() => ({
  voile: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', paddingHorizontal: TAILLES.marge },
  carte: { backgroundColor: THEME.card, borderRadius: RAYON.grand, paddingHorizontal: 22, paddingTop: 28, paddingBottom: 12, alignItems: 'stretch', ...THEME.shadow },
  logo: { width: 72, height: 72, borderRadius: 24, borderWidth: 1, borderColor: THEME.border, alignSelf: 'center', marginBottom: 16 },
  titre: { fontSize: 34, fontWeight: '800', color: THEME.ink, letterSpacing: -0.68, lineHeight: 40, textAlign: 'center' },
  sousTitre: { fontSize: 13, color: THEME.muted, marginTop: 6, textAlign: 'center', lineHeight: 19, fontWeight: '600' },
  bouton: { marginTop: 22 },
  lien: { alignItems: 'center', paddingVertical: 12 },
  lienTxt: { color: THEME.ink, fontSize: 15, fontWeight: '600' },
  plusTard: { color: THEME.muted, fontSize: 14, fontWeight: '600' },
}));
