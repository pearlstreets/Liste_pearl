// Chrono du temps de récupération, dessiné en vues (aucune image) : remontoir, cadran blanc, anneau qui se
// vide et aiguille. ChronoDessin est fixe (carte « Temps de récupération » à venir) ; ChronoRepos suit l'heure
// de fin du repos en cours et peut afficher à côté le temps restant en gros, couleur bordeaux (« 90 secondes »).
// Le décompte lui-même (fin, vibration, son) reste à l'écran qui gère le repos : ici seulement l'affichage.
import React, { memo, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { A, RingTimer } from './kit';
import { creerStyles, selonMode } from '../../ui/apparence';

/** Couleur bordeaux du temps restant (lisible sur blanc et sur fond sombre). */
export const bordeaux = () => selonMode('#A8233D', '#F08A9A');

/** Secondes restantes d'un repos { end, total }, arrondies au-dessus, jamais négatives ; gel : repos en pause
 * (ms restantes figées). */
export const secondesRestantes = (end, now, gel) =>
  Math.max(0, Math.ceil((gel != null ? gel : end - now) / 1000));

/** « 90 secondes » (« 1 seconde » au singulier). */
export const secondesTexte = (t, n) =>
  n === 1
    ? t('muscu.sx.col_seconde', { defaultValue: '{{n}} seconde', n })
    : t('muscu.sx.col_secondes', { defaultValue: '{{n}} secondes', n });

/** Chrono fixe : progress 0..1 (part du repos qui reste), size en points. */
export const ChronoDessin = memo(function ChronoDessin({ progress = 1, size = 64 }) {
  const couronne = Math.max(6, Math.round(size * 0.16));
  const anneau = size - couronne;
  const epais = Math.max(3, Math.round(anneau * 0.08));
  const interieur = anneau - epais * 2;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: anneau, height: size, alignItems: 'center' }} pointerEvents="none">
      <View
        style={[
          s.couronne,
          { width: Math.round(couronne * 0.9), height: Math.round(couronne * 0.75), borderRadius: 2 },
        ]}
      />
      <View style={[s.tige, { height: Math.round(couronne * 0.25), width: Math.max(2, Math.round(couronne * 0.35)) }]} />
      <RingTimer progress={p} size={anneau} thickness={epais} color={bordeaux()} trackColor={A.line}>
        <View style={{ width: interieur, height: interieur, alignItems: 'center', justifyContent: 'center' }}>
          {/* Aiguille : tourne avec le temps écoulé (le conteneur carré tourne autour de son centre). */}
          <View
            style={{
              position: 'absolute',
              width: interieur,
              height: interieur,
              alignItems: 'center',
              transform: [{ rotate: `${Math.round((1 - p) * 360)}deg` }],
            }}
          >
            <View
              style={[
                s.aiguille,
                { width: Math.max(2, Math.round(size / 40)), height: interieur / 2 - 2, marginTop: 2 },
              ]}
            />
          </View>
          <View style={[s.axe, { width: Math.max(4, size / 14), height: Math.max(4, size / 14) }]} />
        </View>
      </RingTimer>
    </View>
  );
});

/**
 * Chrono du repos en cours : rest { end, total } (total en secondes). texte : affiche à droite le temps
 * restant en gros (« 85 secondes »), dessous avec vertical (zone étroite du portrait). t : traduction.
 */
export default function ChronoRepos({ rest, size = 64, texte = false, vertical = false, t }) {
  const [now, setNow] = useState(Date.now());
  const end = rest ? rest.end : 0;
  // Repos en pause : temps restant figé, aucune horloge.
  const gel = rest && rest.gel != null ? rest.gel : null;
  useEffect(() => {
    if (!end || gel != null) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [end, gel]);
  const reste = secondesRestantes(end, now, gel);
  const total = Math.max(1, (rest && rest.total) || 1);
  const libelle = secondesTexte(t, reste);
  return (
    <View
      style={vertical ? s.colonne : s.rangee}
      accessible
      accessibilityLabel={`${t('muscu.sx.col_recup', 'Temps de récupération')}, ${libelle}`}
    >
      <ChronoDessin progress={reste / total} size={size} />
      {texte ? (
        <Text style={[s.texte, vertical && s.texteDessous, { fontSize: Math.max(18, Math.round(size * 0.16)) }]} maxFontSizeMultiplier={1.2}>
          {libelle}
        </Text>
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  rangee: { flexDirection: 'row', alignItems: 'center' },
  colonne: { alignItems: 'center' },
  texteDessous: { marginLeft: 0, marginTop: 10, textAlign: 'center' },
  couronne: { backgroundColor: A.ink },
  tige: { backgroundColor: A.muted },
  aiguille: { backgroundColor: bordeaux(), borderRadius: 1 },
  axe: { position: 'absolute', borderRadius: 99, backgroundColor: bordeaux() },
  texte: {
    marginLeft: 14,
    fontWeight: '800',
    color: bordeaux(),
    fontVariant: ['tabular-nums'],
  },
}));
