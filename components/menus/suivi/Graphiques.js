// Petits graphiques sobres faits en View (aucune dépendance) : barres avec trait d'objectif, courbe simple.
import React, { memo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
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
 * (vides si trop nombreuses). Le trait fin marque l'objectif de chaque tranche.
 */
export const Barres = memo(function Barres({
  valeurs,
  hauteur = 110,
  etiquettes,
  couleur,
  description,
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
              {o !== null ? <View style={[s.objectif, { bottom: o }]} /> : null}
              <View
                style={{
                  height: h,
                  borderTopLeftRadius: fines ? 1 : 3,
                  borderTopRightRadius: fines ? 1 : 3,
                  backgroundColor:
                    x.v && x.objectif && x.v > x.objectif * 1.1 ? C.muted : couleur || C.ink,
                }}
              />
            </View>
          );
        })}
      </View>
      {etiquettes ? (
        <View style={s.etiquettes}>
          {etiquettes.map((e, i) => (
            <Text key={`${i}-${e}`} style={s.etiquette} numberOfLines={1}>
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
      angle: `${Math.atan2(dy, dx)}rad`,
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
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.borderInput,
  },
  col: { flex: 1, justifyContent: 'flex-end', height: '100%' },
  objectif: { position: 'absolute', left: -2, right: -2, height: 1, backgroundColor: C.faint },
  etiquettes: { flexDirection: 'row', marginTop: 6 },
  etiquette: { flex: 1, fontSize: 11, color: C.muted, textAlign: 'center' },
  segment: { position: 'absolute', height: 2, backgroundColor: C.ink, borderRadius: 1 },
  point: { position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: C.ink },
  pointClair: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.faint,
  },
}));
