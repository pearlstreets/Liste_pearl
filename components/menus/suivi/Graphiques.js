// Petits graphiques sobres faits en View (aucune dépendance) : barres avec trait d'objectif, courbe simple.
import React, { memo, useState } from 'react';
import { I18nManager, View, Text } from 'react-native';
import { C } from './kit';
import { creerStyles } from '../../ui/apparence';
import useT from '../useT';

const arrondi = (v) => Math.round(v * 10) / 10;

/**
 * Résumé d'une série pour VoiceOver et TalkBack : { n, min, max, dernier, tendance } ou null sans valeur.
 * tendance : 'hausse' | 'baisse' | 'stable' (dernière valeur comparée à la première, écart de 2 % au moins).
 */
export function resumeSerie(valeurs) {
  const l = (Array.isArray(valeurs) ? valeurs : [])
    .filter((v) => v !== null && v !== undefined && v !== '')
    .map(Number)
    .filter((v) => Number.isFinite(v));
  if (!l.length) return null;
  const premier = l[0];
  const dernier = l[l.length - 1];
  const seuil = Math.max(Math.abs(premier) * 0.02, 1e-9);
  const tendance =
    l.length < 2 || Math.abs(dernier - premier) < seuil
      ? 'stable'
      : dernier > premier
        ? 'hausse'
        : 'baisse';
  return {
    n: l.length,
    min: arrondi(Math.min(...l)),
    max: arrondi(Math.max(...l)),
    dernier: arrondi(dernier),
    tendance,
  };
}

/** Texte lu par le lecteur d'écran pour une série (description facultative en tête). */
export function libelleSerie(t, valeurs, description) {
  const r = resumeSerie(valeurs);
  const corps = r
    ? `${t('suivi.grapheResume', { n: r.n, min: r.min, max: r.max, dernier: r.dernier })} ${t(
        `suivi.graphe_${r.tendance}`
      )}`
    : t('suivi.grapheVide');
  return description ? `${description}. ${corps}` : corps;
}

/**
 * Barres verticales. valeurs : [{ cle, v (nombre ou null), objectif? }], etiquettes : textes sous les barres
 * (vides si trop nombreuses). Le trait fin marque l'objectif de chaque tranche. Chaque barre remplit une piste
 * claire ; `actif` : rang de la tranche en cours, son étiquette est en gras.
 */
export const Barres = memo(function Barres({
  valeurs,
  hauteur = 110,
  etiquettes,
  couleur,
  description,
  actif = -1,
}) {
  const t = useT();
  const max = Math.max(
    1,
    ...valeurs.map((x) => Number(x.v) || 0),
    ...valeurs.map((x) => Number(x.objectif) || 0)
  );
  const fines = valeurs.length > 14;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={libelleSerie(
        t,
        valeurs.map((x) => (x.v ? Number(x.v) : null)),
        description
      )}
    >
      <View style={[s.zone, { height: hauteur }]}>
        {valeurs.map((x) => {
          const h = x.v ? Math.max(2, (Number(x.v) / max) * hauteur) : 0;
          const o = x.objectif ? (Number(x.objectif) / max) * hauteur : null;
          return (
            <View key={x.cle} style={[s.col, { marginHorizontal: fines ? 1 : 3 }]}>
              <View style={[s.piste, { borderRadius: fines ? 3 : 8 }]}>
                <View
                  style={{
                    height: h,
                    borderRadius: fines ? 3 : 8,
                    backgroundColor:
                      x.v && x.objectif && x.v > x.objectif * 1.1 ? C.muted : couleur || C.accent,
                  }}
                />
              </View>
              {o !== null ? <View style={[s.objectif, { bottom: o }]} /> : null}
            </View>
          );
        })}
      </View>
      {etiquettes ? (
        <View style={s.etiquettes}>
          {etiquettes.map((e, i) => (
            <Text key={`${i}-${e}`} style={[s.etiquette, i === actif && s.etiquetteActive]} numberOfLines={1}>
              {e}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
});

/**
 * Courbe simple : points (nombres ou null = pas de donnée) reliés par des segments fins, de gauche à droite.
 * secondaire : deuxième série (pesées brutes) en points discrets.
 */
export const Courbe = memo(function Courbe({ points, secondaire, hauteur = 110, description }) {
  const t = useT();
  const [largeur, setLargeur] = useState(0);
  const tous = [...points, ...(secondaire || [])].filter((v) => Number.isFinite(v));
  const a11y = {
    accessible: true,
    accessibilityRole: 'image',
    accessibilityLabel: libelleSerie(t, points, description),
  };
  if (!tous.length) return <View style={{ height: hauteur }} {...a11y} />;
  let min = Math.min(...tous);
  let max = Math.max(...tous);
  if (max - min < 1) {
    min -= 0.5;
    max += 0.5;
  }
  const n = points.length;
  const x = (i) => (n <= 1 ? largeur / 2 : (i / (n - 1)) * (largeur - 8) + 4);
  const y = (v) => hauteur - 6 - ((v - min) / (max - min)) * (hauteur - 12);
  const pts = points
    .map((v, i) => (Number.isFinite(v) ? { x: x(i), y: y(v) } : null))
    .filter(Boolean);
  const segments = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    segments.push({
      key: i,
      left: (a.x + b.x) / 2 - len / 2,
      top: (a.y + b.y) / 2 - 1,
      width: len,
      // En arabe, `left` est mis en miroir par React Native, pas l'angle.
      angle: `${Math.atan2(dy, dx) * (I18nManager.isRTL ? -1 : 1)}rad`,
    });
  }
  return (
    <View
      style={{ height: hauteur }}
      onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}
      {...a11y}
    >
      {largeur > 0 ? (
        <>
          {(secondaire || []).map((v, i) =>
            Number.isFinite(v) ? (
              <View key={`p${i}`} style={[s.pointClair, { left: x(i) - 2, top: y(v) - 2 }]} />
            ) : null
          )}
          {segments.map((g) => (
            <View
              key={g.key}
              style={[
                s.segment,
                { left: g.left, top: g.top, width: g.width, transform: [{ rotate: g.angle }] },
              ]}
            />
          ))}
          {pts.length ? (
            <View
              style={[
                s.point,
                { left: pts[pts.length - 1].x - 3.5, top: pts[pts.length - 1].y - 3.5 },
              ]}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
});

const s = creerStyles(() => ({
  zone: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  col: { flex: 1, justifyContent: 'flex-end', height: '100%' },
  piste: { flex: 1, justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: C.subtle },
  objectif: { position: 'absolute', left: -2, right: -2, height: 2, borderRadius: 1, backgroundColor: C.ink },
  etiquettes: { flexDirection: 'row', marginTop: 6 },
  etiquetteActive: { color: C.ink, fontWeight: '800' },
  etiquette: { flex: 1, fontSize: 12, color: C.muted, textAlign: 'center' },
  segment: { position: 'absolute', height: 3, backgroundColor: C.vert, borderRadius: 2 },
  point: { position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: C.ink },
  pointClair: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.faint,
  },
}));
