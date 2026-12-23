// Exercices d'une séance, dans sa carte (Sport > Programme) : image, nom, séries et repos. À droite de chacun,
// « ••• » ouvre un petit menu : le remplacer, le régler (séries, répétitions, repos, ordre), le retirer.
// Un appui sur la ligne ouvre la fiche de l'exercice. Les changements s'enregistrent tout de suite.
import React, { memo, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, TouchableOpacity, useWindowDimensions } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { A, TYPE, MAX_FONT } from './kit';
import { RAYON, TAILLES, ESPACE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

/** Hauteur d'une ligne du menu, et du menu entier (3 lignes, marges comprises). */
const LIGNE_MENU = 48;
const HAUT_MENU = LIGNE_MENU * 3 + 8;

/**
 * Menu « ••• » : posé dans la carte (pas dans une fenêtre à part), pour que la galerie ou les réglages puissent
 * s'ouvrir aussitôt après.
 */
const Menu = ({ top, choix, nom, onFermer, fermer }) => (
  <>
    <Pressable style={s.voile} onPress={onFermer} accessibilityRole="button" accessibilityLabel={fermer} />
    <View style={[s.menu, { top }]}>
      {choix.map((c, k) => (
        <TouchableOpacity
          key={c.icon}
          onPress={() => {
            onFermer();
            c.faire();
          }}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel={`${c.label}, ${nom}`}
          style={[s.menuLigne, k > 0 && s.trait]}
        >
          <Ionicons name={c.icon} size={19} color={A.ink} />
          <Text maxFontSizeMultiplier={MAX_FONT} style={s.menuTxt} numberOfLines={1}>
            {c.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  </>
);

/** Props : t, lignes [{ cle, nom, detail, image, absent, modifiable }], plein, lecture, actions par rang dans lignes. */
export default memo(function SeanceLignes({
  t,
  lignes,
  plein,
  lecture,
  onFiche,
  onRemplacer,
  onRegler,
  onRetirer,
  onAjouter,
}) {
  const { height } = useWindowDimensions();
  // Menu ouvert : { i, top }. Place de chaque ligne dans la carte, pour poser le menu à côté de ses points.
  const [menu, setMenu] = useState(null);
  const places = useRef({});
  useEffect(() => {
    setMenu(null);
  }, [lignes.length]);
  const ouvrir = (i, e) => {
    const p = places.current[i];
    if (!p) return;
    const milieu = p.y + p.height / 2;
    const dessus = milieu - 18 - HAUT_MENU;
    // Bas de l'écran : le menu s'ouvre vers le haut, sinon il passerait sous la barre d'onglets.
    const versLeHaut = e.nativeEvent.pageY > height * 0.6 && dessus >= 0;
    setMenu({ i, top: versLeHaut ? dessus : milieu + 18 });
  };
  const ouvert = menu && lignes[menu.i] ? menu : null;
  return (
    // Menu qui descend sous la dernière ligne (séance d'un ou deux exercices) : la carte s'agrandit avec lui.
    <View style={ouvert && { minHeight: ouvert.top + HAUT_MENU }}>
      {lignes.length ? null : <TexteEquilibre style={s.vide}>{t('muscu.pg_emptyDay')}</TexteEquilibre>}
      {lignes.map((x, i) => (
        <View
          key={x.cle}
          style={[s.ligne, i > 0 && s.trait]}
          onLayout={(e) => {
            places.current[i] = e.nativeEvent.layout;
          }}
        >
          <TouchableOpacity
            onPress={() => onFiche(i)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`${x.nom}, ${x.detail}`}
            style={[s.fiche, x.absent && s.absent]}
          >
            {x.image}
            <View style={s.corps}>
              <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={s.nom} lignesMax={2}>
                {x.nom}
              </TexteEquilibre>
              <Text maxFontSizeMultiplier={MAX_FONT} style={s.detail} numberOfLines={2}>
                {x.detail}
              </Text>
            </View>
          </TouchableOpacity>
          {lecture || !x.modifiable ? null : (
            <TouchableOpacity
              onPress={(e) => ouvrir(i, e)}
              activeOpacity={0.6}
              accessibilityRole="button"
              accessibilityLabel={`${t('muscu.sx.options')}, ${x.nom}`}
              accessibilityState={{ expanded: !!ouvert && ouvert.i === i }}
              style={s.points}
            >
              <Ionicons name="ellipsis-horizontal" size={22} color={A.muted} />
            </TouchableOpacity>
          )}
        </View>
      ))}
      {plein || lecture ? null : (
        <TouchableOpacity
          onPress={onAjouter}
          activeOpacity={0.75}
          accessibilityRole="button"
          style={s.ajouter}
        >
          <Ionicons name="add" size={22} color={A.ink} />
          <Text maxFontSizeMultiplier={MAX_FONT} style={s.ajouterTxt} numberOfLines={1}>
            {t('muscu.pg_addExercise')}
          </Text>
        </TouchableOpacity>
      )}
      {ouvert ? (
        <Menu
          top={ouvert.top}
          nom={lignes[ouvert.i].nom}
          fermer={t('common.close')}
          onFermer={() => setMenu(null)}
          choix={[
            { icon: 'swap-horizontal', label: t('muscu.wk_menu_swap'), faire: () => onRemplacer(ouvert.i) },
            { icon: 'options-outline', label: t('muscu.pg_regler'), faire: () => onRegler(ouvert.i) },
            { icon: 'trash-outline', label: t('muscu.mp_retirerSeance'), faire: () => onRetirer(ouvert.i) },
          ]}
        />
      ) : null}
    </View>
  );
});

const s = creerStyles(() => ({
  vide: { ...TYPE.small, textAlign: 'center', paddingVertical: ESPACE.xl },
  ligne: { flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.m },
  trait: { borderTopWidth: 1, borderTopColor: A.line },
  corps: { flex: 1 },
  nom: { fontSize: 16, lineHeight: 20, fontWeight: '700', color: A.ink },
  detail: { fontSize: 13, fontWeight: '500', color: A.muted, marginTop: 1 },
  absent: { opacity: 0.5 },
  fiche: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  points: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  voile: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  menu: {
    position: 'absolute',
    right: 0,
    minWidth: 190,
    maxWidth: '80%',
    paddingHorizontal: ESPACE.m,
    paddingVertical: 4,
    borderRadius: RAYON.bouton,
    backgroundColor: SOMBRE ? '#24262A' : '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  menuLigne: { height: LIGNE_MENU, flexDirection: 'row', alignItems: 'center' },
  menuTxt: { fontSize: 15, fontWeight: '600', color: A.ink, marginLeft: ESPACE.m, flexShrink: 1 },
  ajouter: {
    minHeight: TAILLES.champ,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.bouton,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: A.ring,
    marginTop: ESPACE.s,
  },
  ajouterTxt: { fontSize: 15, fontWeight: '700', color: A.ink, marginLeft: ESPACE.s },
}));
