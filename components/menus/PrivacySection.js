// Réglages : partage de la semaine avec les proches, mesure d'usage anonyme, export de mes données.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Share, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SectionTitle } from './ui';
import { Ligne } from './RemindersSection';
import { useMenus } from './MenusContext';
import useT from './useT';
import { isMenusUsageEnabled, setMenusUsageEnabled } from '../../services/menusUsage';
import { viderEcrans } from '../../services/ecransUsage';
import { LEGAL_URLS } from '../../services/config';
import { T } from './theme';
import { MARCHE } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { SYNC_KEYS } from '../../lib/menus/sync';
import { MENUS_KEY, suiviPourCompte } from '../../lib/menus/storage';
import { personnesPourCompte } from '../../lib/menus/personnes';
import { DEFAULT_LIST_ID, KEY_ACTIVE_LIST, loadListItems } from '../../lib/listStore';

/**
 * Portabilité (RGPD art. 20) : les données sauvegardées sur le compte (clés SYNC_KEYS), lues sur
 * l'appareil, et les articles de « Ma liste », sans les photos (fichiers du téléphone). Une clé illisible
 * est sautée. Ne lève jamais.
 */
export async function donneesExportables(now = new Date()) {
  const donnees = {};
  for (const k of SYNC_KEYS) {
    try {
      const raw = await AsyncStorage.getItem(MENUS_KEY[k]);
      if (raw === null || raw === undefined || raw === '') continue;
      const p = JSON.parse(raw);
      let v =
        p && typeof p === 'object' && !Array.isArray(p) && Number.isInteger(p.v) && 'data' in p
          ? p.data
          : p;
      if (v === null || v === undefined) continue;
      if (k === 'suivi') v = suiviPourCompte(v);
      else if (k === 'personnes') v = personnesPourCompte(v);
      donnees[k] = v;
    } catch {
      // clé illisible : sautée
    }
  }
  try {
    const r = await loadListItems(DEFAULT_LIST_ID, await AsyncStorage.getItem(KEY_ACTIVE_LIST));
    if (r.ok && r.items.length > 0) donnees.maListe = r.items;
  } catch {
    // liste illisible : sautée
  }
  return { app: 'Pearl List', format: 1, exportedAt: now.toISOString(), data: donnees };
}

export default function PrivacySection({ connected }) {
  const t = useT();
  const { familyShare, updateFamilyShare } = useMenus();
  const [usage, setUsage] = useState(true);
  useEffect(() => {
    let vivant = true;
    isMenusUsageEnabled().then((on) => vivant && setUsage(on));
    return () => {
      vivant = false;
    };
  }, []);
  const changeUsage = useCallback((on) => {
    setUsage(on);
    setMenusUsageEnabled(on);
    if (!on) viderEcrans();
  }, []);
  const exportEnCours = useRef(false);
  const exporter = useCallback(async () => {
    if (exportEnCours.current) return;
    exportEnCours.current = true;
    try {
      const json = JSON.stringify(await donneesExportables(), null, 2);
      await Share.share({ title: t('settings.exportTitle'), message: json });
    } catch {
      Alert.alert(t('settings.exportLabel'), t('settings.exportError'));
    } finally {
      exportEnCours.current = false;
    }
  }, [t]);
  return (
    <>
      <SectionTitle title={t('settings.privacy')} />
      {connected ? (
        <Ligne
          label={t('settings.familyShareLabel')}
          hint={t('settings.familyShareHint')}
          on={familyShare.enabled}
          onChange={updateFamilyShare}
        />
      ) : null}
      <Ligne
        label={t('settings.usageLabel')}
        hint={t('settings.usageHint')}
        on={usage}
        onChange={changeUsage}
      />
      <View style={s.legal}>
        <TexteEquilibre style={s.legalTxt}>{t('settings.exportHint')}</TexteEquilibre>
        <TouchableOpacity
          onPress={exporter}
          accessibilityRole="button"
          hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
        >
          <Text style={s.legalLink}>{t('settings.exportLabel')}</Text>
        </TouchableOpacity>
      </View>
      <View style={s.legal}>
        <TexteEquilibre style={s.legalTxt}>
          {t('settings.privacyNote', {
            defaultValue: 'Le détail des données utilisées et de vos droits figure dans notre politique de confidentialité.',
          })}
        </TexteEquilibre>
        <TouchableOpacity
          onPress={() => Linking.openURL(LEGAL_URLS.privacy).catch(() => {})}
          accessibilityRole="link"
          hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
        >
          <Text style={s.legalLink}>{t('settings.privacyLink', { defaultValue: 'Politique de confidentialité' })}</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

const s = creerStyles(() => ({
  legal: { paddingVertical: 8 },
  legalTxt: { fontSize: 13, color: T.muted, lineHeight: 18 },
  legalLink: { fontSize: 15, fontWeight: '600', color: MARCHE.terraDark, marginTop: 4, textDecorationLine: 'underline' },
}));
