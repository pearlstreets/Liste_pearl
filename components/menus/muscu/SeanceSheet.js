// « Modifier » une séance (Sport > Programme) : une page avec tous ses exercices en images. À droite de
// chacun, « ••• » ouvre un petit menu : le remplacer, le régler (séries, répétitions, repos, ordre), le retirer. « Annuler » rend le dernier
// exercice remplacé, ajouté ou retiré. Les changements s'enregistrent tout de suite.
// children : feuilles ouvertes par-dessus la page (réglages, galerie), dans la même fenêtre.
import React, { memo, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, TouchableOpacity, useWindowDimensions } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { Sheet, BlackButton, A, TYPE, MAX_FONT } from './kit';
import { RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

/** Hauteur d'une ligne du menu, et du menu entier (3 lignes, marges comprises). */
const LIGNE_MENU = 48;
const HAUT_MENU = LIGNE_MENU * 3 + 8;

/**
 * Menu « ••• » : posé dans la page (pas dans une fenêtre à part), pour que la galerie ou les réglages puissent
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

const Bouton = ({ icon, label, a11y, onPress, disabled }) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={disabled}
    activeOpacity={0.75}
    accessibilityRole="button"
    accessibilityLabel={a11y || label}
    accessibilityState={{ disabled: !!disabled }}
    hitSlop={{ top: 4, bottom: 4 }}
    style={[s.bouton, !label && s.boutonIcone, disabled && s.inactif]}
  >
    <Ionicons name={icon} size={18} color={A.ink} />
    {label ? (
      <Text maxFontSizeMultiplier={MAX_FONT} style={s.boutonTxt} numberOfLines={1}>
        {label}
      </Text>
    ) : null}
  </TouchableOpacity>
);

/** Props : t, titre, resume, lignes [{ cle, nom, detail, image }], plein, lecture, actions par index. */
export default memo(function SeanceSheet({
  t,
  visible,
  onClose,
  titre,
  resume,
  lignes,
  plein,
  lecture,
  onRemplacer,
  onRegler,
  onRetirer,
  onAjouter,
  onReglerSeance,
  onAnnuler,
  children,
}) {
  const { height } = useWindowDimensions();
  // Menu ouvert : { i, top }. Place de chaque ligne dans la page, pour poser le menu à côté de ses points.
  const [menu, setMenu] = useState(null);
  const places = useRef({});
  useEffect(() => {
    setMenu(null);
  }, [visible, lignes.length]);
  const ouvrir = (i, e) => {
    const p = places.current[i];
    if (!p) return;
    const milieu = p.y + p.height / 2;
    const dessus = milieu - 18 - HAUT_MENU;
    // Bas de l'écran : le menu s'ouvre vers le haut, sinon il passerait sous « Terminer ».
    const versLeHaut = e.nativeEvent.pageY > height * 0.6 && dessus >= 0;
    setMenu({ i, top: versLeHaut ? dessus : milieu + 18 });
  };
  const ouvert = menu && lignes[menu.i] ? menu : null;
  return (
    <Sheet
      visible={!!visible}
      onClose={onClose}
      full
      title={titre}
      footer={
        <View style={s.pied}>
          <BlackButton label={t('muscu.av_pg_finish')} icon="checkmark" onPress={onClose} height={54} />
        </View>
      }
    >
      <View style={s.page}>
        <View style={s.tete}>
          <Text maxFontSizeMultiplier={MAX_FONT} style={s.resume} numberOfLines={1}>
            {resume}
          </Text>
          {onAnnuler ? (
            <Bouton icon="arrow-undo" label={t('muscu.sx.undo', 'Annuler')} onPress={onAnnuler} />
          ) : null}
          <Bouton
            icon="ellipsis-horizontal"
            a11y={t('muscu.mp_seanceReglages', 'Régler la séance')}
            onPress={onReglerSeance}
            disabled={lecture}
          />
        </View>

        {lignes.length ? null : <TexteEquilibre style={s.vide}>{t('muscu.pg_emptyDay')}</TexteEquilibre>}
        {lignes.map((x, i) => (
          <View
            key={x.cle}
            style={[s.ligne, i > 0 && s.trait]}
            onLayout={(e) => {
              places.current[i] = e.nativeEvent.layout;
            }}
          >
            {x.image}
            <View style={s.corps}>
              <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={s.nom} numberOfLines={2}>
                {x.nom}
              </TexteEquilibre>
              <Text maxFontSizeMultiplier={MAX_FONT} style={s.detail} numberOfLines={1}>
                {x.detail}
              </Text>
            </View>
            <TouchableOpacity
              onPress={(e) => ouvrir(i, e)}
              disabled={lecture}
              activeOpacity={0.6}
              accessibilityRole="button"
              accessibilityLabel={`${t('muscu.sx.options')}, ${x.nom}`}
              accessibilityState={{ disabled: !!lecture, expanded: !!ouvert && ouvert.i === i }}
              style={[s.points, lecture && s.inactif]}
            >
              <Ionicons name="ellipsis-horizontal" size={22} color={A.muted} />
            </TouchableOpacity>
          </View>
        ))}
        {plein ? null : (
          <TouchableOpacity
            onPress={onAjouter}
            disabled={lecture}
            activeOpacity={0.75}
            accessibilityRole="button"
            style={[s.ajouter, lecture && s.inactif]}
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
      {children}
    </Sheet>
  );
});

const s = creerStyles(() => ({
  pied: { paddingTop: ESPACE.m },
  tete: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s },
  resume: { flex: 1, fontSize: 14, fontWeight: '600', color: A.muted },
  vide: { ...TYPE.small, textAlign: 'center', paddingVertical: ESPACE.xl },
  ligne: { flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.m },
  trait: { borderTopWidth: 1, borderTopColor: A.line },
  corps: { flex: 1 },
  nom: { fontSize: 16, lineHeight: 20, fontWeight: '700', color: A.ink },
  detail: { fontSize: 13, fontWeight: '500', color: A.muted, marginTop: 1 },
  // Assez haut pour que le menu tienne, même avec un seul exercice.
  page: { minHeight: 330 },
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
  bouton: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.bouton,
    backgroundColor: SOMBRE ? '#24262A' : '#EEF0EB',
    paddingHorizontal: ESPACE.m,
    flexShrink: 1,
  },
  boutonIcone: { width: 44, paddingHorizontal: 0, flexShrink: 0 },
  boutonTxt: { ...TYPO.boutonPetit, color: A.ink, marginLeft: ESPACE.s, flexShrink: 1 },
  inactif: { opacity: 0.4 },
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
    marginBottom: ESPACE.l,
  },
  ajouterTxt: { fontSize: 15, fontWeight: '700', color: A.ink, marginLeft: ESPACE.s },
}));
