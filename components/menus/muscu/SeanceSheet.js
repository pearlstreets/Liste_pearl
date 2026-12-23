// « Modifier » une séance (Sport > Programme) : une page avec tous ses exercices en images. Sous chacun, trois
// boutons : le remplacer, le régler (séries, répétitions, repos, ordre), le retirer. « Annuler » rend le dernier
// exercice remplacé, ajouté ou retiré. Les changements s'enregistrent tout de suite.
// children : feuilles ouvertes par-dessus la page (réglages, galerie), dans la même fenêtre.
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { Sheet, BlackButton, A, TYPE, MAX_FONT } from './kit';
import { RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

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
        <View key={x.cle} style={[s.ligne, i > 0 && s.trait]}>
          {x.image}
          <View style={s.corps}>
            <Text maxFontSizeMultiplier={MAX_FONT} style={s.nom} numberOfLines={2}>
              {x.nom}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT} style={s.detail} numberOfLines={1}>
              {x.detail}
            </Text>
            <View style={s.boutons}>
              <Bouton
                icon="swap-horizontal"
                label={t('muscu.wk_menu_swap')}
                a11y={t('recettesPlus.sub.a11y', { name: x.nom })}
                onPress={() => onRemplacer(i)}
                disabled={lecture}
              />
              <Bouton
                icon="options-outline"
                a11y={`${t('muscu.av_pg_modify')}, ${x.nom}`}
                onPress={() => onRegler(i)}
                disabled={lecture}
              />
              <Bouton
                icon="trash-outline"
                a11y={`${t('muscu.pg_remove')}, ${x.nom}`}
                onPress={() => onRetirer(i)}
                disabled={lecture}
              />
            </View>
          </View>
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
  boutons: { flexDirection: 'row', gap: ESPACE.s, marginTop: ESPACE.s },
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
