// Fiche d'un pain, d'un gâteau ou d'une viennoiserie : « Le faire moi-même » (mode cuisine pas à pas) ou
// « L'acheter tout fait » (article ajouté à Ma Liste, puis commande sur le site de l'enseigne choisie).
// Logique : lib/menus/toutFait.js ; enseignes et affiliation (éteinte par défaut) : lib/menus/enseignes.js.
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, TAILLES } from './theme';
import { RAYON } from '../ui/marche';
import { PrimaryButton, GhostButton } from './ui';
import { Sheet } from './Sheets';
import useT from './useT';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { openUrl } from '../../lib/menus/enseignes';
import {
  ajouterToutFait,
  basculerFavori,
  chargerFavoris,
  enseignesTriees,
  liensEnseigne,
  onFavorisChange,
} from '../../lib/menus/toutFait';

/** Carte « Le faire ou l'acheter ? » avec ses deux grands boutons. */
export const FaireOuAcheter = memo(function FaireOuAcheter({ onFaire, onAcheter, faireLoading }) {
  const t = useT();
  return (
    <View style={s.carte}>
      <Text style={s.titre}>{t('toutFait.titre')}</Text>
      <View style={s.rangee}>
        <PrimaryButton
          icon="restaurant-outline"
          label={t('toutFait.faire')}
          loading={faireLoading}
          onPress={onFaire}
          style={s.bouton}
        />
        <View style={{ height: 10 }} />
        <PrimaryButton
          soft
          icon="bag-handle-outline"
          label={t('toutFait.acheter')}
          onPress={onAcheter}
          style={s.bouton}
        />
      </View>
    </View>
  );
});

const MODES = [
  ['chercher', 'search-outline', 'toutFait.chercher'],
  ['drive', 'car-outline', 'toutFait.drive'],
  ['livraison', 'bicycle-outline', 'toutFait.livraison'],
  ['magasin', 'location-outline', 'toutFait.magasin'],
];

/** Feuille « L'acheter tout fait » : Ma Liste d'abord, puis les enseignes (favorites en tête). */
export const AcheterToutFaitSheet = memo(function AcheterToutFaitSheet({
  recetteId,
  nom,
  terme,
  onClose,
}) {
  const t = useT();
  const [favoris, setFavoris] = useState([]);
  const [etat, setEtat] = useState('pret'); // pret | envoi | ok | erreur | partagee

  useEffect(() => {
    let vivant = true;
    chargerFavoris().then((f) => vivant && setFavoris(f));
    const off = onFavorisChange((f) => vivant && setFavoris(f));
    return () => {
      vivant = false;
      off();
    };
  }, []);

  const enseignes = useMemo(() => enseignesTriees(favoris), [favoris]);

  const ajouter = useCallback(async () => {
    if (etat === 'envoi') return;
    setEtat('envoi');
    const st = await ajouterToutFait(recetteId, nom);
    setEtat(st === 'ok' ? 'ok' : st === 'refused_shared' ? 'partagee' : 'erreur');
  }, [etat, recetteId, nom]);

  const ouvrir = useCallback(
    async (url) => {
      // L'article est d'abord mis dans Ma Liste (rien n'est perdu si l'on revient sans commander).
      if (etat === 'pret' || etat === 'erreur') {
        const st = await ajouterToutFait(recetteId, nom);
        setEtat(st === 'ok' ? 'ok' : st === 'refused_shared' ? 'partagee' : 'erreur');
      }
      const ok = await openUrl(url);
      if (!ok) Alert.alert(t('toutFait.lienImpossible'));
    },
    [etat, recetteId, nom, t]
  );

  const message =
    etat === 'ok'
      ? t('toutFait.ajoute')
      : etat === 'partagee'
        ? t('toutFait.partagee')
        : etat === 'erreur'
          ? t('toutFait.erreur')
          : null;

  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <Text style={s.feuilleTitre} numberOfLines={1}>
        {t('toutFait.acheter')}
      </Text>
      <Text style={s.nom} numberOfLines={2}>
        {nom}
      </Text>
      <PrimaryButton
        icon={etat === 'ok' ? 'checkmark' : 'add'}
        label={etat === 'ok' ? t('toutFait.ajoute') : t('toutFait.ajouter')}
        loading={etat === 'envoi'}
        disabled={etat === 'ok'}
        onPress={ajouter}
      />
      {message && etat !== 'ok' ? (
        <TexteEquilibre style={s.alerte}>{message}</TexteEquilibre>
      ) : null}

      <Text style={s.section}>{t('toutFait.commander')}</Text>
      <TexteEquilibre style={s.aide}>{t('toutFait.favoris')}</TexteEquilibre>
      <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
        {enseignes.map((e, i) => {
          const fav = favoris.includes(e.id);
          const liens = liensEnseigne(e, terme || nom);
          return (
            <View key={e.id} style={[s.ligne, i > 0 && s.sep]}>
              <View style={s.entete}>
                <Text style={s.enseigne} numberOfLines={1}>
                  {e.name}
                </Text>
                <TouchableOpacity
                  onPress={() => basculerFavori(e.id, favoris)}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: fav }}
                  accessibilityLabel={t(fav ? 'toutFait.retirerFavori' : 'toutFait.ajouterFavori', {
                    nom: e.name,
                  })}
                  style={s.etoile}
                >
                  <Ionicons name={fav ? 'star' : 'star-outline'} size={22} color={T.ink} />
                </TouchableOpacity>
              </View>
              <View style={s.modes}>
                {MODES.map(([k, icon, cle]) =>
                  liens[k] ? (
                    <TouchableOpacity
                      key={k}
                      onPress={() => ouvrir(liens[k])}
                      style={s.mode}
                      activeOpacity={0.8}
                      accessibilityRole="link"
                      accessibilityLabel={`${t(cle)}, ${e.name}`}
                    >
                      <Ionicons name={icon} size={16} color={T.ink} style={{ marginRight: 6 }} />
                      <Text style={s.modeTxt} numberOfLines={1}>
                        {t(cle)}
                      </Text>
                    </TouchableOpacity>
                  ) : null
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
      <TexteEquilibre style={s.note}>{t('toutFait.note')}</TexteEquilibre>
      <GhostButton label={t('common.close')} onPress={onClose} />
    </Sheet>
  );
});

const s = creerStyles(() => ({
  carte: {
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    marginTop: 16,
  },
  titre: { fontSize: 17, fontWeight: '700', color: T.ink, marginBottom: 12 },
  // l'un sous l'autre, pleine largeur : libellés entiers, même en grand texte
  rangee: { flexDirection: 'column' },
  bouton: { alignSelf: 'stretch' },
  feuilleTitre: { fontSize: 20, fontWeight: '700', color: T.ink },
  nom: { fontSize: 15, color: T.muted, marginTop: 4, marginBottom: 16 },
  alerte: { fontSize: 14, color: T.danger, marginTop: 8 },
  section: { fontSize: 17, fontWeight: '700', color: T.ink, marginTop: 24 },
  aide: { fontSize: 13, color: T.muted, marginTop: 4, marginBottom: 8 },
  ligne: { paddingVertical: 12 },
  sep: { borderTopWidth: 1, borderTopColor: T.border },
  entete: { flexDirection: 'row', alignItems: 'center' },
  enseigne: { flex: 1, fontSize: 16, fontWeight: '700', color: T.ink },
  etoile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  modes: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  mode: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 14,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: T.border,
    marginRight: 8,
    marginTop: 8,
  },
  modeTxt: { fontSize: 14, fontWeight: '600', color: T.ink },
  note: { fontSize: 12, color: T.muted, marginTop: 12, marginBottom: 8 },
}));
