// Salles de sport ou studios de yoga autour de soi, dans l'app (demande du 31/12, avant : renvoi vers le plan du
// téléphone). Liste du plus proche au plus loin, boutiques Pearl Streets réservables d'abord, et la même liste
// sur une carte. Position refusée : la ville du profil, sinon la ville tapée.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE, RAYON } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { Squelette, BlocSquelette } from '../../ui/Squelette';
import { BlackButton, MAX_FONT, Sheet } from './kit';
import { apiGet } from '../../../services/api';
import { proximite, urlCoach, villeDe } from '../../../lib/menus/coachs';
import {
  GENRES_LISTE,
  cheminLieux,
  kmLisible,
  urlItineraire,
  zoneCarte,
} from '../../../lib/menus/salles';

/** Position du téléphone, autorisation demandée ici (on vient de toucher « près de moi »), sinon null. */
export async function lirePosition() {
  try {
    const L = require('expo-location');
    let perm = await L.getForegroundPermissionsAsync();
    if (!perm.granted && perm.canAskAgain !== false)
      perm = await L.requestForegroundPermissionsAsync();
    if (!perm || !perm.granted) return null;
    let pos = await L.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 }).catch(() => null);
    if (!pos) pos = await L.getCurrentPositionAsync({ accuracy: L.Accuracy.Balanced });
    const c = pos && pos.coords;
    return c && Number.isFinite(c.latitude) && Number.isFinite(c.longitude)
      ? { lat: c.latitude, lng: c.longitude }
      : null;
  } catch {
    return null;
  }
}

const VUES = ['liste', 'carte'];

function LieuxAutour({ t, genre, boutiques, lieu, onClose }) {
  const { i18n } = useTranslation();
  const { height } = useWindowDimensions();
  const [etat, setEtat] = useState('charge'); // charge, ok, position, panne
  const [rep, setRep] = useState(null); // { ville, centre, lieux }
  const [gps, setGps] = useState(false);
  const [vue, setVue] = useState('liste');
  const [choisi, setChoisi] = useState(null);
  const [saisie, setSaisie] = useState('');
  const dernier = useRef(null);
  const vivant = useRef(true);
  const villeProfil = lieu ? String(lieu.city || lieu.postalCode || '').trim() : '';

  const chercher = useCallback(
    async (ou) => {
      dernier.current = ou;
      setEtat('charge');
      try {
        const r = await apiGet(cheminLieux(genre, ou));
        if (!vivant.current) return;
        const d = r && r.data;
        if (!d || !Array.isArray(d.lieux)) throw new Error('lieux');
        setRep(d);
        setGps(!!ou.gps);
        setChoisi(null);
        setEtat('ok');
      } catch (e) {
        if (vivant.current) setEtat(e && e.status === 400 ? 'position' : 'panne');
      }
    },
    [genre]
  );

  useEffect(() => {
    vivant.current = true;
    lirePosition().then((p) => {
      if (!vivant.current) return;
      if (p) chercher({ ...p, gps: true });
      else if (villeProfil) chercher({ ville: villeProfil });
      else setEtat('position');
    });
    return () => {
      vivant.current = false;
    };
    // Une seule recherche à l'ouverture.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const perles = useMemo(() => {
    const ici = { ...lieu, city: (rep && rep.ville) || (lieu && lieu.city) || '' };
    return (boutiques || [])
      .filter((b) => b.genres.some((g) => GENRES_LISTE[genre].includes(g)))
      .filter((b) => proximite(b.address, ici) > 0);
  }, [boutiques, genre, lieu, rep]);

  const lieux = (rep && rep.lieux) || [];
  const zone = useMemo(() => (rep ? zoneCarte(rep.centre, rep.lieux) : null), [rep]);
  // react-native-maps chargé seulement quand la carte s'affiche (absent de l'aperçu web).
  const Cartes = vue === 'carte' && Platform.OS !== 'web' ? require('react-native-maps') : null;
  const km = (l) => t('suivi.km', { n: kmLisible(l.distance_m, i18n && i18n.language) });
  const itineraire = (l) => Linking.openURL(urlItineraire(l, Platform.OS)).catch(() => {});
  const valider = () => saisie.trim() && chercher({ ville: saisie.trim() });

  const ligne = (l) => (
    <TouchableOpacity
      key={l.id}
      style={s.ligne}
      activeOpacity={0.7}
      onPress={() => {
        setChoisi(l);
        setVue('carte');
      }}
      accessibilityRole="button"
      accessibilityLabel={[l.nom, l.adresse, km(l)].filter(Boolean).join(', ')}
      accessibilityHint={t('muscu.salles_carte')}
    >
      <View style={s.textes}>
        <Text style={s.nom} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
          {l.nom}
        </Text>
        {l.adresse ? (
          <Text style={s.meta} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
            {l.adresse}
          </Text>
        ) : null}
      </View>
      <Text style={s.km} maxFontSizeMultiplier={MAX_FONT}>
        {km(l)}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={MARCHE.muted} />
    </TouchableOpacity>
  );

  return (
    <Sheet
      visible
      full
      onClose={onClose}
      title={t(`muscu.salles_plan_${genre}`)}
      cle={vue}
      defilement={{ scrollEnabled: vue === 'liste' }}
    >
      {etat === 'charge' ? (
        <Squelette>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <BlocSquelette key={i} style={s.attente} />
          ))}
        </Squelette>
      ) : null}

      {etat === 'position' ? (
        <View style={s.message}>
          <Text style={s.meta} maxFontSizeMultiplier={MAX_FONT}>
            {t('muscu.salles_position')}
          </Text>
          <TextInput
            style={s.champ}
            value={saisie}
            onChangeText={setSaisie}
            onSubmitEditing={valider}
            placeholder={t('muscu.salles_ville')}
            placeholderTextColor={MARCHE.muted}
            accessibilityLabel={t('muscu.salles_ville')}
            returnKeyType="search"
            autoCorrect={false}
          />
          <BlackButton label={t('common.ok')} onPress={valider} disabled={!saisie.trim()} />
        </View>
      ) : null}

      {etat === 'panne' ? (
        <View style={s.message}>
          <Text style={s.meta} maxFontSizeMultiplier={MAX_FONT}>
            {t('muscu.salles_panne')}
          </Text>
          <BlackButton
            label={t('common.retry')}
            onPress={() => chercher(dernier.current || { ville: villeProfil })}
          />
        </View>
      ) : null}

      {etat === 'ok' ? (
        <>
          {rep.ville ? (
            <Text style={[s.meta, s.autour]} maxFontSizeMultiplier={MAX_FONT}>
              {t('muscu.salles_autour', { ville: rep.ville })}
            </Text>
          ) : null}
          {lieux.length ? (
            <View style={s.vues}>
              {VUES.map((v) => (
                <TouchableOpacity
                  key={v}
                  style={[s.vue, vue === v && s.vueActive]}
                  onPress={() => setVue(v)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: vue === v }}
                >
                  <Ionicons
                    name={v === 'liste' ? 'list' : 'map-outline'}
                    size={18}
                    color={vue === v ? MARCHE.card : MARCHE.ink}
                  />
                  <Text
                    style={[s.vueTexte, vue === v && s.vueTexteActif]}
                    maxFontSizeMultiplier={MAX_FONT}
                  >
                    {t(`muscu.salles_${v}`)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {vue === 'carte' && lieux.length ? (
            <View>
              <View style={[s.carte, { height: Math.max(220, Math.round(height * 0.46)) }]}>
                {Cartes ? (
                  <Cartes.default
                    style={s.plein}
                    provider={Cartes.PROVIDER_DEFAULT}
                    initialRegion={
                      choisi
                        ? {
                            latitude: choisi.lat,
                            longitude: choisi.lng,
                            latitudeDelta: 0.02,
                            longitudeDelta: 0.02,
                          }
                        : zone
                    }
                    showsUserLocation={gps}
                    pitchEnabled={false}
                    rotateEnabled={false}
                  >
                    {lieux.map((l) => (
                      <Cartes.Marker
                        key={l.id}
                        coordinate={{ latitude: l.lat, longitude: l.lng }}
                        title={l.nom}
                        onPress={() => setChoisi(l)}
                      />
                    ))}
                  </Cartes.default>
                ) : null}
              </View>
              {choisi ? (
                <View style={s.fiche}>
                  <Text style={s.nom} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
                    {choisi.nom}
                  </Text>
                  <Text style={s.meta} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
                    {[km(choisi), choisi.adresse].filter(Boolean).join(' · ')}
                  </Text>
                  <BlackButton
                    label={t('express.route')}
                    icon="navigate-outline"
                    onPress={() => itineraire(choisi)}
                    style={s.itineraire}
                  />
                </View>
              ) : null}
            </View>
          ) : (
            <View>
              {perles.length ? (
                <Text style={s.titre} maxFontSizeMultiplier={MAX_FONT}>
                  {t('muscu.salles_perle')}
                </Text>
              ) : null}
              {perles.map((b) => (
                <TouchableOpacity
                  key={`p${b.id}`}
                  style={s.ligne}
                  activeOpacity={0.7}
                  onPress={() =>
                    Linking.openURL(urlCoach(b.name, b.refCode, b.categorie)).catch(() => {})
                  }
                  accessibilityRole="link"
                  accessibilityHint={t('muscu.coachs_reserver')}
                >
                  <View style={s.textes}>
                    <Text style={s.nom} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
                      {b.name}
                    </Text>
                    <Text style={s.meta} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                      {villeDe(b.address)}
                    </Text>
                  </View>
                  <Text style={s.reserver} maxFontSizeMultiplier={MAX_FONT}>
                    {t('muscu.coachs_reserver')}
                  </Text>
                </TouchableOpacity>
              ))}
              {perles.length && lieux.length ? <View style={s.separe} /> : null}
              {lieux.map(ligne)}
              {!lieux.length && !perles.length ? (
                <Text style={[s.meta, s.vide]} maxFontSizeMultiplier={MAX_FONT}>
                  {t('muscu.salles_aucune')}
                </Text>
              ) : null}
            </View>
          )}
          {lieux.length ? (
            <Text style={s.source} maxFontSizeMultiplier={MAX_FONT}>
              {t('muscu.salles_source')}
            </Text>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}

export default memo(LieuxAutour);

const s = creerStyles(() => ({
  attente: { height: 56, borderRadius: RAYON.carte, marginBottom: ESPACE.m },
  message: { gap: ESPACE.m, paddingTop: ESPACE.s },
  champ: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: RAYON.carte,
    paddingHorizontal: ESPACE.m,
    fontSize: 16,
    color: MARCHE.ink,
    backgroundColor: MARCHE.card,
  },
  autour: { marginBottom: ESPACE.s },
  vues: { flexDirection: 'row', gap: ESPACE.s, marginBottom: ESPACE.m },
  vue: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.card,
  },
  vueActive: { backgroundColor: MARCHE.ink, borderColor: MARCHE.ink },
  vueTexte: { fontSize: 15, fontWeight: '600', color: MARCHE.ink },
  vueTexteActif: { color: MARCHE.card },
  titre: { fontSize: 15, fontWeight: '700', color: MARCHE.ink },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.s,
    minHeight: 64,
    paddingVertical: ESPACE.s,
    borderBottomWidth: 1,
    borderBottomColor: MARCHE.border,
  },
  textes: { flex: 1 },
  nom: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: MARCHE.ink },
  meta: { fontSize: 14, lineHeight: 20, color: MARCHE.muted },
  km: { fontSize: 14, fontWeight: '600', color: MARCHE.ink },
  reserver: {
    fontSize: 14,
    fontWeight: '700',
    color: MARCHE.ink,
    textDecorationLine: 'underline',
  },
  separe: { height: ESPACE.m },
  vide: { textAlign: 'center', paddingVertical: ESPACE.xl || 32 },
  carte: {
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: MARCHE.border,
    overflow: 'hidden',
  },
  plein: { flex: 1 },
  fiche: { paddingTop: ESPACE.m },
  itineraire: { marginTop: ESPACE.m },
  source: { fontSize: 11, lineHeight: 16, color: MARCHE.muted, marginTop: ESPACE.m },
}));
