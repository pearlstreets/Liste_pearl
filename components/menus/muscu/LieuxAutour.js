// Salles de sport ou studios de yoga autour de soi, dans l'app (demande du 31/12, avant : renvoi vers le plan du
// téléphone). Liste du plus proche au plus loin, boutiques Pearl Streets réservables d'abord, et la même liste
// sur une carte. En haut, toujours : une ville à taper ou « Autour de moi ». À l'ouverture sans position : la
// ville du profil.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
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
import PhotoLieu from './PhotoLieu';
import RepereLieu from './RepereLieu';
import { apiGet } from '../../../services/api';
import { urlCoach, villeDe } from '../../../lib/menus/coachs';
import { cartesNatives } from './cartesNatives';
import { cleLieux, compteActuel, ecrireGarde, effacerGarde, lireGarde, recent } from './gardeSport';
import {
  arrondir,
  cheminLieux,
  kmLisible,
  lireLieux,
  perlesAutour,
  proche,
  urlItineraire,
  zoneCarte,
} from '../../../lib/menus/salles';

const DELAI = 5000; // sans position au bout de 5 s (en intérieur) : la dernière connue, sinon la ville du profil
const MINUTE = 60 * 1000;
const AGE_MAX = 7 * 24 * 60 * MINUTE; // liste gardée sur le téléphone, montrée avant la relecture
const auPlusTard = (p, ms) =>
  Promise.race([p, new Promise((ok) => setTimeout(() => ok(null), ms))]);

/** Position du téléphone, autorisation demandée ici (on vient de toucher « près de moi »), sinon null. */
export async function lirePosition() {
  try {
    const L = require('expo-location');
    let perm = await L.getForegroundPermissionsAsync();
    if (!perm.granted && perm.canAskAgain !== false)
      perm = await L.requestForegroundPermissionsAsync();
    if (!perm || !perm.granted) return null;
    const connue = (maxAge) =>
      auPlusTard(
        Promise.resolve(L.getLastKnownPositionAsync({ maxAge })).catch(() => null),
        1000
      );
    let pos = await connue(10 * MINUTE);
    if (!pos) {
      // Android, localisation éteinte : la fenêtre « Activer » a son propre temps, hors des 5 s.
      if (Platform.OS === 'android')
        await auPlusTard(
          Promise.resolve(L.enableNetworkProviderAsync()).catch(() => null),
          30000
        );
      pos = await auPlusTard(
        L.getCurrentPositionAsync({
          accuracy: L.Accuracy.Balanced,
          mayShowUserSettingsDialog: false,
        }).catch(() => null),
        DELAI
      );
    }
    if (!pos) pos = await connue(60 * MINUTE);
    const c = pos && pos.coords;
    if (!c || !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return null;
    return { lat: c.latitude, lng: c.longitude };
  } catch {
    return null;
  }
}

/** Ville où l'on est, pas celle du profil : elle choisit les boutiques Pearl Streets montrées. La liste des
 *  salles ne l'attend pas. */
export async function lireVille({ lat, lng }) {
  try {
    const L = require('expo-location');
    const r = await auPlusTard(
      Promise.resolve(L.reverseGeocodeAsync({ latitude: lat, longitude: lng })),
      3000
    );
    const ici = (r && r[0]) || {};
    return { city: ici.city || '', postalCode: ici.postalCode || '' };
  } catch {
    return null;
  }
}

/** Localisation refusée ou retirée ? (position nulle : simple échec, ou plus le droit de la lire) */
async function positionRefusee() {
  try {
    const perm = await require('expo-location').getForegroundPermissionsAsync();
    return !!perm && !perm.granted;
  } catch {
    return false;
  }
}

const VUES = ['liste', 'carte'];

function LieuxAutour({ t, genre, boutiques, lieu, onClose }) {
  const { i18n } = useTranslation();
  const { height } = useWindowDimensions();
  const [etat, setEtat] = useState('charge'); // charge, ok, position, inconnue, panne
  const [rep, setRep] = useState(null); // { ville, centre, lieux }
  const [ici, setIci] = useState(null); // position du téléphone utilisée, sinon null
  const [adresse, setAdresse] = useState(null); // ville de cette position, arrivée après la liste
  const [vue, setVue] = useState('liste');
  const [ailleurs, setAilleurs] = useState(false); // ville tapée : plus « près de moi »
  const [choisi, setChoisi] = useState(null);
  const [saisie, setSaisie] = useState('');
  const dernier = useRef(null);
  const tour = useRef(0); // seule la dernière demande compte (ville tapée pendant la recherche de la position)
  const vivant = useRef(true);
  const gardee = useRef(null); // { ou, rep } : dernière liste enregistrée, `ou` = la demande qui l'a donnée
  const ville0 = useRef(null); // même valeur que `adresse`, lue hors du rendu
  const pour = useRef(compteActuel());
  const [lointaine, setLointaine] = useState(0); // la carte se recadre quand on a changé de ville
  const villeProfil = lieu ? String(lieu.city || lieu.postalCode || '').trim() : '';

  const poserAdresse = useCallback((v) => {
    ville0.current = v;
    setAdresse(v);
  }, []);

  /** Garde la liste sur le téléphone : position ou ville du profil, jamais une ville tapée. */
  const enregistrer = useCallback(() => {
    const { ou, rep: d } = gardee.current;
    if (!d.lieux.length) return effacerGarde(cleLieux(genre));
    const g = { at: Date.now(), rep: d, ici: ou.lat ? arrondir(ou) : null };
    return ecrireGarde(
      cleLieux(genre),
      { ...g, adresse: ou.lat ? ville0.current : null, profil: ou.ville || '' },
      pour.current
    );
  }, [genre]);

  // `silencieux` : une liste gardée est affichée, elle reste jusqu'à la réponse et en cas d'échec.
  // `loin` : elle vient d'un autre endroit, sa ville part avec elle.
  const chercher = useCallback(
    async (ou, { silencieux = false, loin = false } = {}) => {
      const n = ++tour.current;
      dernier.current = ou;
      if (!silencieux) setEtat('charge');
      try {
        const r = await apiGet(cheminLieux(genre, ou));
        if (!vivant.current || n !== tour.current) return false;
        const { etat: suite, rep: d } = lireLieux(r);
        if (!d) {
          if (!silencieux) setEtat(suite);
          return false;
        }
        if (loin) {
          poserAdresse(null);
          setLointaine((x) => x + 1);
        }
        setRep(d);
        setIci(ou.lat ? ou : null);
        if (!silencieux || loin) setChoisi(null);
        setEtat('ok');
        if (ou.lat || ou.profil) {
          gardee.current = { ou, rep: d };
          enregistrer();
        }
        return true;
      } catch {
        if (vivant.current && n === tour.current && !silencieux) setEtat('panne');
        return false;
      }
    },
    [genre, enregistrer, poserAdresse]
  );

  // `affichee` : liste gardée déjà à l'écran (ouverture), relue sans la retirer.
  const autourDeMoi = (secours, affichee = null) => {
    const n = ++tour.current;
    dernier.current = null;
    if (!affichee) {
      poserAdresse(null);
      setSaisie('');
      setAilleurs(false);
      setEtat('charge');
    }
    lirePosition().then(async (p) => {
      if (!vivant.current || n !== tour.current) return;
      if (p) {
        const loin = !!affichee && !proche(p, affichee.ici);
        const liste = chercher(p, { silencieux: !!affichee, loin });
        const v = await lireVille(p);
        // Ailleurs : la nouvelle ville n'arrive qu'avec la nouvelle liste.
        if (loin && !(await liste)) return;
        if (!vivant.current || dernier.current !== p) return;
        // Ville illisible : celle déjà gardée pour cet endroit reste.
        if (affichee && !loin && ville0.current && !(v && v.city)) return;
        poserAdresse(v || {});
        if (gardee.current && gardee.current.ou === p) enregistrer();
        return;
      }
      if (affichee && affichee.ici) {
        const refusee = await positionRefusee();
        if (!vivant.current || n !== tour.current || !refusee) return;
        effacerGarde(cleLieux(genre));
        poserAdresse(null);
      }
      if (secours)
        chercher({ ville: secours, profil: true }, { silencieux: !!affichee && !affichee.ici });
      else setEtat('position');
    });
  };

  useEffect(() => {
    vivant.current = true;
    const n = ++tour.current;
    lireGarde(cleLieux(genre)).then((g) => {
      // Ville tapée ou « Autour de moi » touché entre-temps : la liste gardée ne compte plus.
      if (!vivant.current || n !== tour.current) return;
      const bonne =
        g &&
        recent(g.at, AGE_MAX) &&
        g.rep &&
        Array.isArray(g.rep.lieux) &&
        (g.ici || (villeProfil && g.profil === villeProfil));
      if (bonne) {
        setRep(g.rep);
        setIci(g.ici);
        poserAdresse(g.adresse || null);
        setEtat('ok');
      }
      autourDeMoi(villeProfil, bonne ? g : null);
    });
    return () => {
      vivant.current = false;
    };
    // Une seule recherche à l'ouverture.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ou = ici && adresse; // seulement pour la position du téléphone, jamais pour une ville tapée
  const ville = (rep && rep.ville) || (ou && ou.city) || '';
  const perles = useMemo(
    () => perlesAutour(boutiques, genre, { city: ville, postalCode: (ou && ou.postalCode) || '' }),
    [boutiques, genre, ou, ville]
  );

  const lieux = (rep && rep.lieux) || [];
  // Ville pas encore connue : une boutique Pearl Streets peut encore arriver, « aucune salle » attend.
  const vide = etat === 'ok' && !lieux.length && !perles.length;
  const attendVille = vide && !!ici && !adresse;
  const zone = useMemo(() => (rep ? zoneCarte(rep.centre, rep.lieux) : null), [rep]);
  // react-native-maps chargé seulement quand la carte s'affiche (absent de l'aperçu web).
  const Cartes = vue === 'carte' ? cartesNatives() : null;
  const km = (l) => t('suivi.km', { n: kmLisible(l.distance_m, i18n && i18n.language) });
  const itineraire = (l) => Linking.openURL(urlItineraire(l, Platform.OS)).catch(() => {});
  const valider = () => {
    if (!saisie.trim()) return;
    Keyboard.dismiss();
    setAilleurs(true);
    chercher({ ville: saisie.trim() });
  };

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
      <PhotoLieu uri={l.image} genre={genre} taille={52} />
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

  // Lieu touché : sous la carte, toujours visible même sur un petit téléphone.
  const fiche =
    etat === 'ok' && vue === 'carte' && choisi ? (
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
    ) : null;

  return (
    <Sheet
      visible
      full
      onClose={onClose}
      title={t(ailleurs ? 'muscu.salles_titre' : `muscu.salles_plan_${genre}`)}
      cle={vue}
      defilement={{ scrollEnabled: vue === 'liste' }}
      footer={fiche}
    >
      <View style={s.barre}>
        <View style={s.champ}>
          <Ionicons name="search" size={18} color={MARCHE.muted} />
          <TextInput
            style={s.saisie}
            value={saisie}
            onChangeText={setSaisie}
            onSubmitEditing={valider}
            placeholder={t('muscu.salles_ville')}
            placeholderTextColor={MARCHE.muted}
            accessibilityLabel={t('muscu.salles_ville')}
            returnKeyType="search"
            autoCorrect={false}
            maxFontSizeMultiplier={MAX_FONT}
          />
        </View>
        <TouchableOpacity
          style={s.moi}
          activeOpacity={0.7}
          onPress={() => autourDeMoi()}
          accessibilityRole="button"
        >
          <Ionicons name="locate-outline" size={18} color={MARCHE.ink} />
          <Text style={s.vueTexte} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
            {t('muscu.salles_moi')}
          </Text>
        </TouchableOpacity>
      </View>

      {etat === 'charge' || attendVille ? (
        <Squelette>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <BlocSquelette key={i} style={s.attente} />
          ))}
        </Squelette>
      ) : null}

      {etat === 'position' || etat === 'inconnue' ? (
        <Text style={[s.meta, s.vide]} maxFontSizeMultiplier={MAX_FONT}>
          {t(`muscu.salles_${etat}`)}
        </Text>
      ) : null}

      {etat === 'panne' ? (
        <View style={s.message}>
          <Text style={s.meta} maxFontSizeMultiplier={MAX_FONT}>
            {t('muscu.salles_panne')}
          </Text>
          <BlackButton
            label={t('common.retry')}
            onPress={() => (dernier.current ? chercher(dernier.current) : autourDeMoi(villeProfil))}
          />
        </View>
      ) : null}

      {etat === 'ok' ? (
        <>
          {ville ? (
            <Text style={[s.meta, s.autour]} maxFontSizeMultiplier={MAX_FONT}>
              {t('muscu.salles_autour', { ville })}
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
              <View
                style={[
                  s.carte,
                  { height: Math.max(180, Math.round(height * (choisi ? 0.3 : 0.45))) },
                ]}
              >
                {Cartes ? (
                  <Cartes.default
                    key={lointaine}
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
                    showsUserLocation={!!ici}
                    pitchEnabled={false}
                    rotateEnabled={false}
                  >
                    {lieux.map((l) => (
                      <RepereLieu
                        key={l.id}
                        Marker={Cartes.Marker}
                        lieu={l}
                        genre={genre}
                        actif={!!choisi && choisi.id === l.id}
                        onChoisir={setChoisi}
                      />
                    ))}
                  </Cartes.default>
                ) : null}
                <Text style={s.sourceCarte} pointerEvents="none" allowFontScaling={false}>
                  {t('muscu.salles_source')}
                </Text>
              </View>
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
                  <PhotoLieu
                    uri={b.cover || (b.products.find((p) => p.image) || {}).image || ''}
                    genre={genre}
                    taille={52}
                    photo
                  />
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
              {vide && !attendVille ? (
                <Text style={[s.meta, s.vide]} maxFontSizeMultiplier={MAX_FONT}>
                  {t('muscu.salles_aucune')}
                </Text>
              ) : null}
            </View>
          )}
          {vue === 'liste' && lieux.length ? (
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
  barre: { flexDirection: 'row', gap: ESPACE.s, marginBottom: ESPACE.m },
  champ: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: 24,
    paddingHorizontal: ESPACE.m,
    backgroundColor: MARCHE.card,
  },
  saisie: { flex: 1, minWidth: 0, minHeight: 46, padding: 0, fontSize: 16, color: MARCHE.ink },
  moi: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '55%',
    minHeight: 48,
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: 24,
    paddingHorizontal: ESPACE.m,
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
    gap: ESPACE.m,
    minHeight: 72,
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
  sourceCarte: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 10,
    color: MARCHE.ink,
    backgroundColor: MARCHE.card,
    borderTopLeftRadius: 6,
    overflow: 'hidden',
  },
  source: { fontSize: 11, lineHeight: 16, color: MARCHE.muted, marginTop: ESPACE.m },
}));
