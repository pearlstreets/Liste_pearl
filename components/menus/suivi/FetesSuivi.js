// Fêtes du suivi, montées une seule fois dans l'onglet Muscu (la carte Eau et « Mon suivi du jour » y vivent toutes
// les deux) : objectif d'eau et belle journée en bandeau, 7, 30 et 100 jours réussis en page. Une seule à la fois,
// la plus grande ; règles dans lib/menus/fetesSuivi.js, mémoire dans services/fetesSuivi.js.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import useT from '../useT';
import Toast from '../../ui/Toast';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { Celebration, useCompteur, useMouvementReduit } from '../../ui/anim';
import { useGlisserPourFermer, ZoneFermer } from '../../ui/GlisserPourFermer';
import { basSur, hautSur } from '../../ui/zonesSures';
import { ESPACE, MARCHE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { BlackButton, MAX_FONT } from '../muscu/kit';
import { couleursFete } from '../muscu/MedaillesSerie';
import { contexteJour, serieJours } from '../../../lib/menus/suivi';
import {
  SERIE_RELUE_MAX,
  deciderFete,
  etatFetes,
  meilleureSerie,
  memoireInitiale,
} from '../../../lib/menus/fetesSuivi';
import { seanceEstAffichee } from '../../../lib/menus/muscuResume';
import { leger, succes } from '../../../lib/natif/haptique';
import { jouerSon } from '../../../lib/natif/sons';
import { lireFetesSuivi, noterFetesSuivi } from '../../../services/fetesSuivi';
import { feteCetteVisite, finVisite, noterFete as noterFeteMuscu } from '../../../services/muscuFetes';
import { noterFete as noterFeteAvis } from '../../../services/avisStore';

// Arrivée sur l'écran ou fenêtre qui se ferme : la page finit de bouger avant une fête.
const ATTENTE_MS = 600;
// Durée du bandeau (Toast : 200 + 1200 + 300 ms).
const BANDEAU_MS = 1800;
// La page de l'onglet est déjà sous l'encoche : le bandeau ne l'ajoute pas une seconde fois.
const SANS_MARGE = { top: 0, bottom: 0, left: 0, right: 0 };

/** libre : ni séance, ni fenêtre, ni écran par-dessus. pret : suivi lu. onJournee : la carte du suivi rebondit. */
export default function FetesSuivi({
  suivi,
  ext,
  plan,
  today,
  personneId,
  pret,
  focused,
  libre,
  onJournee,
}) {
  const t = useT();
  const [bandeau, setBandeau] = useState(null); // 'eau' | 'journee'
  const [palier, setPalier] = useState(null);
  const [memoireLue, setMemoireLue] = useState(false);
  const [retour, setRetour] = useState(0);
  const memoire = useRef(null);
  const avant = useRef(null);
  const ouverture = useRef(true);
  const attendre = useRef(true);
  const libreRef = useRef(libre);
  libreRef.current = libre;

  useEffect(() => {
    let vivant = true;
    lireFetesSuivi(personneId).then((m) => {
      if (!vivant) return;
      memoire.current = m;
      setMemoireLue(true);
    });
    return () => {
      vivant = false;
    };
  }, [personneId]);

  // Nouvelle visite : retour sur l'onglet ou dans l'app. Ce qui a changé entre-temps (autre écran, synchro, santé)
  // est noté sans fête : l'état d'avant est oublié.
  useEffect(() => {
    if (!focused) {
      finVisite();
      return;
    }
    avant.current = null;
    ouverture.current = true;
    attendre.current = true;
  }, [focused]);
  useEffect(() => {
    const abo = AppState.addEventListener('change', (x) => {
      if (x === 'background') {
        if (!seanceEstAffichee()) finVisite();
      } else if (x === 'active') {
        // Fenêtre de saisie ouverte (photo, autorisation) : le geste en cours garde son état d'avant.
        if (libreRef.current) avant.current = null;
        ouverture.current = true;
        attendre.current = true;
        setRetour((n) => n + 1);
      }
    });
    return () => abo.remove();
  }, []);

  const opts = useMemo(() => ({ ...ext, plan }), [ext, plan]);
  const ctx = useMemo(() => contexteJour(suivi, today, opts), [suivi, today, opts]);

  useEffect(() => {
    if (!pret || !memoireLue || !focused) return undefined;
    if (!libre) {
      attendre.current = true;
      return undefined;
    }
    const id = setTimeout(
      () => {
        if (seanceEstAffichee() || AppState.currentState === 'background') return;
        attendre.current = false;
        const reussi = (d) => contexteJour(suivi, d, opts).acc.reussi;
        const serie = ctx.acc.reussi ? serieJours(reussi, today, SERIE_RELUE_MAX) : 0;
        const etat = etatFetes(ctx, today, serie);
        const ancienne = memoire.current;
        let r;
        if (ancienne) {
          r = deciderFete({
            avant: avant.current,
            etat,
            memoire: ancienne,
            ouverture: ouverture.current,
            dejaFete: feteCetteVisite(),
          });
        } else {
          const jours = Object.keys((suivi && suivi.jours) || {});
          r = { fete: null, memoire: memoireInitiale(etat, meilleureSerie(jours, reussi, today)) };
        }
        avant.current = etat;
        ouverture.current = false;
        if (JSON.stringify(r.memoire) !== JSON.stringify(ancienne)) {
          memoire.current = r.memoire;
          noterFetesSuivi(personneId, r.memoire);
        }
        if (!r.fete) return;
        // Demande d'avis : un autre jour.
        noterFeteAvis();
        if (r.fete.type === 'palier') {
          // Une seule fenêtre par visite : la médaille de la semaine attend la suivante.
          noterFeteMuscu(today);
          setBandeau(null);
          setPalier(r.fete.palier);
          return;
        }
        if (r.fete.type === 'eau') succes();
        else {
          leger();
          if (onJournee) onJournee();
        }
        setBandeau(r.fete.type);
      },
      attendre.current ? ATTENTE_MS : 0
    );
    return () => clearTimeout(id);
  }, [pret, memoireLue, focused, libre, retour, suivi, opts, ctx, today, personneId, onJournee]);

  useEffect(() => {
    if (!bandeau) return undefined;
    const id = setTimeout(() => setBandeau(null), BANDEAU_MS);
    return () => clearTimeout(id);
  }, [bandeau]);

  return (
    <>
      <View style={s.confettis} pointerEvents="none">
        <Celebration visible={bandeau === 'eau'} taille="mini" couleurs={couleursFete()} />
      </View>
      <SafeAreaInsetsContext.Provider value={SANS_MARGE}>
        <Toast
          visible={!!bandeau}
          message={
            bandeau === 'journee'
              ? t('suivi.fete_journee', 'Belle journée, vos repères sont là !')
              : t('suivi.fete_eau', "Objectif d'eau atteint. Bravo !")
          }
        />
      </SafeAreaInsetsContext.Provider>
      {palier ? (
        <PagePalier
          palier={palier}
          cle={`palier-jours:${personneId || 'moi'}:${palier}`}
          onClose={() => setPalier(null)}
        />
      ) : null}
    </>
  );
}

/** 7, 30 ou 100 jours réussis : page entière au fond de l'app, le nombre compte dans un rond citron. */
function PagePalier({ palier, cle, onClose }) {
  const t = useT();
  const zones = useSafeAreaInsets();
  const reduit = useMouvementReduit();
  const nombre = useCompteur(palier, { cle, duree: 1100, delai: 250, reduit });
  const glisser = useGlisserPourFermer(onClose);
  // Les confettis partent d'un passage de faux à vrai.
  const [pret, setPret] = useState(false);
  useEffect(() => {
    succes();
    jouerSon('bravo');
    setPret(true);
  }, []);
  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <Animated.View
        accessibilityViewIsModal
        style={[s.page, { paddingTop: hautSur(zones), paddingBottom: basSur(zones, ESPACE.l) }, glisser.style]}
      >
        <ZoneFermer glisser={glisser} label={t('suivi.fermer', 'Fermer')} />
        <View style={s.centre} {...glisser.handlersGlisse}>
          <View
            style={s.rond}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text style={s.nombre} numberOfLines={1} adjustsFontSizeToFit allowFontScaling={false}>
              {nombre}
            </Text>
          </View>
          <TexteEquilibre style={s.texte} accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT}>
            {t('suivi.fete_palier', {
              count: palier,
              defaultValue: '{{count}} jours réussis. Quel bel élan !',
            })}
          </TexteEquilibre>
        </View>
        <BlackButton label={t('suivi.fete_continuer', 'Continuer')} onPress={onClose} />
        <Celebration visible={pret && reduit === false} taille="grande" couleurs={couleursFete()} />
      </Animated.View>
    </Modal>
  );
}

const ROND = 176;
const s = creerStyles(() => ({
  // Petits confettis en haut de l'écran seulement, sous le bandeau.
  confettis: { position: 'absolute', top: 0, left: 0, right: 0, height: 280 },
  page: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: MARCHE.bg,
    paddingHorizontal: ESPACE.xl,
  },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  rond: {
    width: ROND,
    height: ROND,
    borderRadius: ROND / 2,
    paddingHorizontal: ESPACE.l,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nombre: {
    fontSize: 76,
    lineHeight: 90,
    fontWeight: '800',
    color: MARCHE.surAccent,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  texte: {
    fontSize: 26,
    lineHeight: 33,
    fontWeight: '800',
    color: MARCHE.ink,
    textAlign: 'center',
    marginTop: ESPACE.xl,
  },
}));
