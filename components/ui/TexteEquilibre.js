// Texte sur plusieurs lignes coupé de façon équilibrée (demande du user le
// 12/12/2026 : jamais un mot seul ou presque sur la dernière ligne, comme
// « Qu'est-ce qu'on mange ce / soir ? »). Même usage que <Text> : après la
// première mise en page, si la dernière ligne est bien plus courte que les
// autres, la largeur du texte est resserrée pour répartir les mots sur le même
// nombre de lignes (équivalent de « text-wrap: balance » du web).
import React from 'react';
import { Text, StyleSheet } from 'react-native';

const SEUIL = 0.62; // dernière ligne plus courte que 62 % de la plus longue : on équilibre
const MARGE = 10; // jeu ajouté à la largeur moyenne (arrondis, ponctuation)

// Texte réellement posé, sans espaces : s'il change après le resserrement,
// c'est que numberOfLines a coupé la fin (« … »).
function texteDesLignes(lignes) {
  return lignes.map((l) => l.text || '').join('').replace(/\s+/g, '');
}

function cleDuTexte(children) {
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(cleDuTexte).join('');
  return '';
}

// lignesMax (facultatif) : si le texte demande plus de lignes, la police est
// réduite par petits pas (jusqu'à 72 %) pour tenir dans ce nombre de lignes,
// au lieu de passer sur une ligne de plus ou d'être coupé.
export default function TexteEquilibre({ style, children, onTextLayout, lignesMax, ...rest }) {
  // Recherche par dichotomie de la plus petite largeur qui garde le même nombre
  // de lignes (jamais une ligne de plus, jamais de fin coupée) : bas = trop serré
  // ou largeur moyenne, haut = largeur qui marche toujours (la plus longue ligne).
  const [largeur, setLargeur] = React.useState(null);
  const [echelle, setEchelle] = React.useState(1);
  const borne = React.useRef(null); // { bas, haut, lignes, texte, etape }
  const cle = cleDuTexte(children);

  // Nouveau texte (langue, valeur) : on repart de la largeur libre. Seulement
  // quand le texte CHANGE (pas au montage : la 1re mise en page peut arriver
  // avant les effets et serait sinon effacée, laissant le texte mal coupé).
  const cleVue = React.useRef(cle);
  React.useEffect(() => {
    if (cleVue.current === cle) return;
    cleVue.current = cle;
    setLargeur(null);
    setEchelle(1);
    borne.current = null;
  }, [cle]);

  // Une étape de la recherche : la largeur essayée est trop serrée, ou convient.
  const juger = React.useCallback((b, essai, tropSerre) => {
    b.vue = essai;
    b.tropSerre = tropSerre;
    if (tropSerre) b.bas = essai;
    else b.haut = essai;
    b.etape += 1;
    if (b.etape >= 6 || b.haut - b.bas <= 4) {
      b.etape = -1; // fini : on garde la plus petite largeur qui marche
      if (essai !== b.haut) setLargeur(b.haut);
      return;
    }
    setLargeur(Math.ceil((b.bas + b.haut) / 2));
  }, []);

  // Largeur changée sans que les lignes bougent : le téléphone ne prévient pas (onTextLayout muet) et la
  // recherche resterait sur une largeur trop serrée. Mêmes lignes = même verdict que l'essai d'avant.
  React.useEffect(() => {
    if (largeur === null) return undefined;
    const attente = setTimeout(() => {
      const b = borne.current;
      if (b && b.etape >= 0 && b.vue !== largeur) juger(b, largeur, !!b.tropSerre);
    }, 120);
    return () => clearTimeout(attente);
  }, [largeur, juger]);

  const surMiseEnPage = React.useCallback(
    (e) => {
      if (onTextLayout) onTextLayout(e);
      const lignes = (e && e.nativeEvent && e.nativeEvent.lines) || [];
      const b = borne.current;
      if (largeur === null) {
        if (lignesMax && lignes.length > lignesMax && echelle > 0.73) {
          setEchelle((x) => Math.round((x - 0.04) * 100) / 100);
          return;
        }
        if (b || lignes.length < 2) return;
        const largeurs = lignes.map((l) => l.width || 0);
        const plusLongue = Math.max(...largeurs);
        const derniere = largeurs[largeurs.length - 1];
        if (!plusLongue || derniere >= plusLongue * SEUIL) return;
        const moyenne = largeurs.reduce((s, l) => s + l, 0) / lignes.length;
        borne.current = { bas: moyenne, haut: Math.ceil(plusLongue) + 2, lignes: lignes.length, texte: texteDesLignes(lignes), etape: 0 };
        setLargeur(Math.ceil(moyenne) + MARGE);
        return;
      }
      if (!b || b.etape < 0) return;
      const tropSerre = lignes.length > b.lignes || texteDesLignes(lignes) !== b.texte;
      juger(b, largeur, tropSerre);
    },
    [largeur, onTextLayout, lignesMax, echelle, juger]
  );

  const aplati = StyleSheet.flatten(style) || {};
  const centre = aplati.textAlign === 'center';
  const resserre = largeur
    ? { maxWidth: largeur, alignSelf: aplati.alignSelf || (centre ? 'center' : undefined) }
    : null;
  const reduit =
    echelle < 1 && aplati.fontSize
      ? { fontSize: aplati.fontSize * echelle, lineHeight: aplati.lineHeight ? aplati.lineHeight * echelle : undefined }
      : null;

  return (
    <Text {...rest} style={[style, reduit, resserre]} onTextLayout={surMiseEnPage}>
      {children}
    </Text>
  );
}
