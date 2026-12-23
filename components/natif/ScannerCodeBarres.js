// Fenêtre plein écran de scan d'un code-barres produit (EAN-13, EAN-8, UPC-A, UPC-E) avec expo-camera,
// chargé par lib/natif/camera.js : sur un binaire sans le module natif, la fenêtre ne s'ouvre jamais
// (les écrans cachent leur bouton avec cameraDisponible()).
import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../ui/IoniconsSens';
import { vueCamera, autoriserCamera } from '../../lib/natif/camera';
import { alerteApresFenetre } from '../../lib/natif/alerteApresFenetre';
import { TYPES_CODES, estCodeProduit, normaliserCode, codeDepuisQR } from '../../lib/codeBarres';
import { TAILLES, RAYON, TYPO } from '../ui/marche';

// Le scan reste sur fond noir en clair comme en sombre (comme l'appareil photo du téléphone).
const BLANC = '#FFFFFF';
const NOIR = '#000000';
const VOILE = 'rgba(0,0,0,0.55)';

const TYPES_AVEC_QR = [...TYPES_CODES, 'qr'];

/**
 * visible, onClose(), onCode(code) : promesse, la fenêtre attend sa fin (recherche du produit).
 * avecQr : lit aussi les QR codes ; un QR qui n'est pas celui d'un produit affiche une aide et le scan continue.
 */
export default function ScannerCodeBarres({ visible, onClose, onCode, avecQr = false }) {
  const { t } = useTranslation();
  const [autorise, setAutorise] = useState(false);
  const [busy, setBusy] = useState(false);
  const [qrInconnu, setQrInconnu] = useState(false);
  const verrou = useRef(false);
  const CameraView = vueCamera();

  useEffect(() => {
    if (!visible) {
      setAutorise(false);
      setBusy(false);
      setQrInconnu(false);
      verrou.current = false;
      return undefined;
    }
    let vivant = true;
    autoriserCamera().then((r) => {
      if (!vivant) return;
      if (r === 'ok') {
        setAutorise(true);
        return;
      }
      onClose();
      if (r === 'refus') {
        alerteApresFenetre(t('natif.scannerTitre'), t('natif.scannerRefus'), [
          { text: t('natif.annuler'), style: 'cancel' },
          { text: t('natif.reglages'), onPress: () => Linking.openSettings().catch(() => {}) },
        ]);
      }
    });
    return () => {
      vivant = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const surScan = async (e) => {
    if (verrou.current) return;
    const qr = !!e && /qr/i.test(String(e.type || ''));
    const code = qr ? codeDepuisQR(e.data) : normaliserCode(e && e.data);
    if (!estCodeProduit(code)) {
      if (qr) setQrInconnu(true);
      return;
    }
    verrou.current = true;
    setBusy(true);
    try {
      await onCode(code);
    } catch {
      /* l'écran appelant affiche son message */
    }
    setBusy(false);
  };

  if (!CameraView) return null;
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
    >
      <View style={st.root}>
        {autorise ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: avecQr ? TYPES_AVEC_QR : TYPES_CODES }}
            onBarcodeScanned={busy ? undefined : surScan}
          />
        ) : null}
        <SafeAreaView style={st.calque} edges={['top', 'bottom']}>
          <View style={st.tete}>
            <Text style={st.titre} numberOfLines={1}>
              {t(avecQr ? 'natif.scannerCode' : 'natif.scannerTitre')}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              style={st.fermer}
              accessibilityRole="button"
              accessibilityLabel={t('natif.fermer')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={24} color={BLANC} />
            </TouchableOpacity>
          </View>
          <View style={st.centre} pointerEvents="none">
            <View style={st.cadre} />
          </View>
          <View style={st.pied}>
            {busy ? (
              <View style={st.etat}>
                <ActivityIndicator size="small" color={BLANC} />
                <Text style={[st.aide, { marginLeft: 10 }]} numberOfLines={1}>
                  {t('natif.scannerRecherche')}
                </Text>
              </View>
            ) : (
              <Text style={st.aide} numberOfLines={2}>
                {t(qrInconnu ? 'natif.scannerQrInconnu' : avecQr ? 'natif.scannerAideCode' : 'natif.scannerAide')}
              </Text>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: NOIR },
  calque: { flex: 1, justifyContent: 'space-between' },
  tete: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: VOILE,
  },
  titre: { flex: 1, ...TYPO.bouton, color: BLANC },
  fermer: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    borderRadius: TAILLES.icone / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cadre: {
    width: '78%',
    aspectRatio: 1.9,
    borderWidth: 2,
    borderColor: BLANC,
    borderRadius: RAYON.carte,
  },
  pied: {
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 16,
    paddingBottom: 20,
    backgroundColor: VOILE,
  },
  etat: { flexDirection: 'row', alignItems: 'center' },
  aide: { fontSize: 15, color: BLANC, textAlign: 'center', fontWeight: '500' },
});
