// Avis d'une recette : note sous le titre, et section « Avis » en bas de la fiche.
// Rien n'est affiché tant que le serveur n'a pas répondu ; sans avis, seulement l'invitation.
import React, { memo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, SERIF } from '../theme';
import { PrimaryButton } from '../ui';
import { Etoiles } from './Etoiles';
import { dateAvis, noteTexte, partsRepartition } from '../../../lib/menus/avis';
import useT from '../useT';

/** Sous le titre : étoiles et « N notes », seulement s'il y a au moins un avis. */
export const NoteEnTete = memo(function NoteEnTete({ avis, lang }) {
  const t = useT();
  const r = avis.pret ? avis.resume : null;
  if (!r || !r.nombre) return null;
  const note = noteTexte(r.moyenne, lang);
  return (
    <View
      style={s.entete}
      accessible
      accessibilityLabel={t('avis.moyenneA11y', {
        note,
        nombre: t('avis.nombreNotes', { count: r.nombre }),
      })}
    >
      <Etoiles moyenne={r.moyenne} taille={15} />
      <Text style={s.enteteTxt}>
        {note} · {t('avis.nombreNotes', { count: r.nombre })}
      </Text>
    </View>
  );
});

const AvisLigne = memo(function AvisLigne({ a, lang, onUtile }) {
  const t = useT();
  const date = dateAvis(a.date, lang);
  return (
    <View style={s.avis}>
      <View style={s.avisHaut}>
        <View style={s.initiale}>
          <Ionicons name="person" size={14} color={T.muted} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.prenom} numberOfLines={1}>
            {a.estLeMien ? t('avis.vous') : a.prenom || t('avis.anonyme')}
          </Text>
          {date ? <Text style={s.date}>{date}</Text> : null}
        </View>
        <Etoiles moyenne={a.note} taille={13} />
      </View>
      {a.texte ? <Text style={s.texte}>{a.texte}</Text> : null}
      {a.estLeMien ? null : (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => onUtile(a.id)}
          style={[s.utile, a.jeTrouveUtile && s.utileOn]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityState={{ selected: a.jeTrouveUtile }}
        >
          <Ionicons
            name={a.jeTrouveUtile ? 'thumbs-up' : 'thumbs-up-outline'}
            size={15}
            color={a.jeTrouveUtile ? T.brandDark : T.muted}
          />
          <Text style={[s.utileTxt, a.jeTrouveUtile && { color: T.brandDark }]}>
            {t('avis.utile', { count: a.utile })}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
});

export const AvisSection = memo(function AvisSection({ avis, lang }) {
  const t = useT();
  if (!avis.pret) return null;
  const r = avis.resume;
  const bouton = (
    <PrimaryButton
      soft
      icon="create-outline"
      label={t(r.monAvis ? 'avis.modifier' : 'avis.rediger')}
      onPress={avis.ouvrirFeuille}
      style={{ marginTop: 14 }}
    />
  );
  if (!r.nombre) {
    return (
      <View style={s.bloc}>
        <Text style={s.h2}>{t('avis.titre')}</Text>
        <Text style={s.premier}>{t('avis.premier')}</Text>
        {bouton}
      </View>
    );
  }
  const note = noteTexte(r.moyenne, lang);
  return (
    <View style={s.bloc}>
      <Text style={s.h2}>{t('avis.titre')}</Text>
      <View style={s.resume}>
        <View
          style={s.moyenne}
          accessible
          accessibilityLabel={t('avis.moyenneA11y', {
            note,
            nombre: t('avis.nombreNotes', { count: r.nombre }),
          })}
        >
          <Text style={s.moyenneTxt}>{t('avis.sur5', { note })}</Text>
          <Etoiles moyenne={r.moyenne} taille={16} style={{ marginTop: 4 }} />
          <Text style={s.nombre}>{t('avis.nombreNotes', { count: r.nombre })}</Text>
        </View>
        <View style={{ flex: 1, marginLeft: 16 }}>
          {partsRepartition(r.repartition, r.nombre).map((b) => (
            <View
              key={b.note}
              style={s.barreLigne}
              accessible
              accessibilityLabel={t('avis.ligneA11y', { n: b.note, count: b.nombre })}
            >
              <Text style={s.barreNote}>{b.note}</Text>
              <Ionicons name="star" size={11} color={T.brand} />
              <View style={s.barre}>
                <View style={[s.barrePleine, { width: `${Math.round(b.part * 100)}%` }]} />
              </View>
              <Text style={s.barreNombre}>{b.nombre}</Text>
            </View>
          ))}
        </View>
      </View>
      {bouton}
      {r.avis.map((a) => (
        <AvisLigne key={a.id} a={a} lang={lang} onUtile={avis.utile} />
      ))}
      {r.pageSuivante ? (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={avis.voirPlus}
          style={s.plus}
          accessibilityRole="button"
        >
          {avis.plusEnCours ? (
            <ActivityIndicator color={T.brand} />
          ) : (
            <Text style={s.plusTxt}>{t('avis.voirPlus')}</Text>
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  );
});

const s = StyleSheet.create({
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  enteteTxt: { fontSize: 13, color: T.muted, fontWeight: '600', marginLeft: 6 },
  bloc: { marginTop: 8 },
  h2: {
    fontFamily: SERIF,
    fontSize: 22,
    fontWeight: '600',
    color: T.ink,
    marginTop: 28,
    marginBottom: 10,
  },
  premier: { fontSize: 15, color: T.muted, lineHeight: 21 },
  resume: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 16,
    padding: 16,
  },
  moyenne: { alignItems: 'center', minWidth: 92 },
  moyenneTxt: { fontFamily: SERIF, fontSize: 28, fontWeight: '600', color: T.ink },
  nombre: { fontSize: 12, color: T.muted, marginTop: 4 },
  barreLigne: { flexDirection: 'row', alignItems: 'center', height: 18 },
  barreNote: {
    width: 12,
    fontSize: 12,
    color: T.muted,
    fontWeight: '600',
    textAlign: 'right',
    marginRight: 3,
  },
  barre: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: T.subtle,
    marginHorizontal: 8,
    overflow: 'hidden',
  },
  barrePleine: { height: 6, borderRadius: 3, backgroundColor: T.brand },
  barreNombre: { minWidth: 22, fontSize: 12, color: T.muted, textAlign: 'right' },
  avis: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: T.border },
  avisHaut: { flexDirection: 'row', alignItems: 'center' },
  initiale: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: T.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  prenom: { fontSize: 14, fontWeight: '700', color: T.ink },
  date: { fontSize: 12, color: T.muted, marginTop: 1 },
  texte: { fontSize: 15, color: T.ink, lineHeight: 21, marginTop: 8 },
  utile: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: '#fff',
  },
  utileOn: { borderColor: T.brand, backgroundColor: T.brandSoft },
  utileTxt: { fontSize: 13, color: T.muted, fontWeight: '600', marginLeft: 6 },
  plus: { height: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  plusTxt: { fontSize: 14, fontWeight: '700', color: T.ink, textDecorationLine: 'underline' },
});
