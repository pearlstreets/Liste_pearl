// « Avant / après » : deux dates au choix, photos (face, profil, dos) et mesures côte à côte avec les écarts.
// Ajout du jour : photo prise ou choisie, mesures en centimètres.
import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Linking,
  StyleSheet,
} from 'react-native';
import ImageCache from '../../ui/ImageCache';
import useT from '../useT';
import { C, Carte, Titre, Etiquette, Bouton, Segments, SERIF } from './kit';
import { RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { adressePhoto, nouvellePhoto, effacerPhoto } from './photosSuivi';
import {
  MESURES,
  VUES,
  dateDe,
  datesAvantApres,
  choisirAvantApres,
  mesureVers,
  dernierPoids,
  comparer,
  ajouterMesure,
  ajouterPhoto,
  retirerPhoto,
} from '../../../lib/menus/suivi';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const fmt = (n, lang) =>
  Number.isFinite(n) ? Number(n).toLocaleString(lang || 'fr', { maximumFractionDigits: 1 }) : '-';
const signe = (n, lang) => (n > 0 ? `+${fmt(n, lang)}` : fmt(n, lang));

function ChoixDate({ dates, valeur, onChange, lang }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingVertical: 4 }}
    >
      {dates.map((d) => {
        const on = d === valeur;
        return (
          <TouchableOpacity
            key={d}
            onPress={() => onChange(d)}
            hitSlop={{ top: 5, bottom: 5, left: 0, right: 0 }}
            style={[s.puce, on && s.puceOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text style={[s.puceTxt, on && { color: C.blanc }]} numberOfLines={1}>
              {new Date(`${d}T12:00:00`).toLocaleDateString(lang || 'fr', {
                day: 'numeric',
                month: 'short',
                year: '2-digit',
              })}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export default function AvantApres({ suivi, ext, modifier, lang, lecture = false }) {
  const t = useT();
  const today = dateDe();
  const dates = useMemo(() => {
    const l = datesAvantApres(suivi);
    return l.includes(today) ? l : [...l, today];
  }, [suivi, today]);
  const [avant, setAvant] = useState(null);
  const [apres, setApres] = useState(null);
  const [vue, setVue] = useState('face');
  const [saisie, setSaisie] = useState(null); // { champ: texte } pendant la saisie des mesures

  const { avant: dAvant, apres: dApres } = choisirAvantApres(dates, avant, apres);

  const ligne = (d) => {
    const mes = mesureVers(suivi, d);
    const exacte = mes && mes.date === d ? mes : null;
    return { ...(exacte || {}), poids: dernierPoids(suivi, d, ext) };
  };
  const cmp = comparer(ligne(dAvant), dApres ? ligne(dApres) : null);
  const photo = (d) => suivi.photos.find((p) => p.date === d && p.vue === vue);

  const ajouter = async (source) => {
    if (lecture) return;
    const r = await nouvellePhoto(source);
    if (r.statut === 'ok') {
      const ancienne = suivi.photos.find((p) => p.date === today && p.vue === vue);
      const apresEcriture = await modifier((x) =>
        ajouterPhoto(x, { date: today, uri: r.uri, vue })
      );
      const gardee = !!apresEcriture && apresEcriture.photos.some((p) => p.uri === r.uri);
      if (!gardee) {
        // Écriture refusée ou impossible : l'ancienne photo reste, la copie inutile est effacée.
        effacerPhoto(r.uri);
        Alert.alert(t('suivi.photoErreurTitre'), t('suivi.photoErreur'));
        return;
      }
      if (ancienne && ancienne.uri !== r.uri) effacerPhoto(ancienne.uri);
      setApres(today);
    } else if (r.statut === 'refuse') {
      // Accès refusé : bouton direct vers les réglages du téléphone pour le rouvrir.
      Alert.alert(t('suivi.photoRefuseeTitre'), t('suivi.photoRefusee'), [
        { text: t('suivi.annuler'), style: 'cancel' },
        {
          text: t('reminders.openSettings'),
          onPress: () => {
            try {
              Promise.resolve(Linking.openSettings()).catch(() => {});
            } catch {}
          },
        },
      ]);
    } else if (r.statut === 'erreur') {
      Alert.alert(t('suivi.photoErreurTitre'), t('suivi.photoErreur'));
    }
  };

  const retirer = (p) =>
    !lecture &&
    Alert.alert(t('suivi.retirerPhotoTitre'), t('suivi.retirerPhoto'), [
      { text: t('suivi.annuler'), style: 'cancel' },
      {
        text: t('suivi.retirer'),
        style: 'destructive',
        onPress: async () => {
          const v = await modifier((x) => retirerPhoto(x, p.date, p.vue));
          // Fichier effacé seulement si le suivi ne la référence plus.
          if (v && !v.photos.some((x) => x.uri === p.uri)) effacerPhoto(p.uri);
        },
      },
    ]);

  const ouvrirSaisie = () => {
    if (lecture) return;
    const m = suivi.mesures.find((x) => x.date === today) || mesureVers(suivi, today) || {};
    const o = {};
    for (const k of MESURES) o[k] = Number.isFinite(m[k]) ? String(m[k]) : '';
    setSaisie(o);
  };
  const enregistrerSaisie = async () => {
    const mesure = { date: today };
    for (const k of MESURES) if (saisie[k]) mesure[k] = saisie[k];
    await modifier((x) => ajouterMesure(x, mesure));
    setSaisie(null);
    setApres(today);
  };

  return (
    <View>
      <Carte>
        <Titre>{t('suivi.avantApres')}</Titre>
        <Etiquette>{t('suivi.avant')}</Etiquette>
        <ChoixDate
          dates={dApres ? dates.slice(0, -1) : dates}
          valeur={dAvant}
          onChange={setAvant}
          lang={lang}
        />
        <Etiquette style={{ marginTop: 12 }}>{t('suivi.apres')}</Etiquette>
        {dApres ? (
          <ChoixDate
            dates={dates.filter((d) => d > dAvant)}
            valeur={dApres}
            onChange={setApres}
            lang={lang}
          />
        ) : (
          <TexteEquilibre style={s.note}>{t('suivi.apresPlusTard')}</TexteEquilibre>
        )}

        <Segments
          style={{ marginTop: 16 }}
          valeur={vue}
          onChange={setVue}
          options={VUES.map((v) => ({ cle: v, label: t(`suivi.vue_${v}`) }))}
        />
        <View style={s.photos}>
          {[dAvant, dApres].map((d, i) => {
            const p = photo(d);
            const uri = p ? adressePhoto(p.uri) : null;
            return (
              <TouchableOpacity
                key={`${i}-${d}`}
                style={s.photoCadre}
                disabled={!p}
                onLongPress={() => p && retirer(p)}
                accessibilityLabel={i === 0 ? t('suivi.avant') : t('suivi.apres')}
              >
                {uri ? (
                  <ImageCache source={{ uri }} style={s.photo} resizeMode="cover" />
                ) : (
                  <TexteEquilibre style={s.sansPhoto}>{t('suivi.sansPhoto')}</TexteEquilibre>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={s.boutons}>
          <Bouton
            petit
            icone="camera-outline"
            label={t('suivi.prendrePhoto')}
            onPress={() => ajouter('camera')}
            style={{ flex: 1, marginRight: ESPACE.m }}
          />
          <Bouton
            petit
            blanc
            icone="images-outline"
            label={t('suivi.choisirPhoto')}
            onPress={() => ajouter('galerie')}
            style={{ flex: 1 }}
          />
        </View>
        <TexteEquilibre style={s.note}>{t('suivi.photoAide')}</TexteEquilibre>
      </Carte>

      <Carte>
        <View style={s.tableTete}>
          <Text style={[s.cellNom, s.teteTxt]}>{t('suivi.mesures')}</Text>
          <Text style={[s.cell, s.teteTxt]}>{t('suivi.avant')}</Text>
          <Text style={[s.cell, s.teteTxt]}>{t('suivi.apres')}</Text>
          <Text style={[s.cell, s.teteTxt]}>{t('suivi.ecart')}</Text>
        </View>
        {['poids', ...MESURES].map((k) => (
          <View key={k} style={s.tableLigne}>
            <Text style={s.cellNom}>{t(`suivi.m_${k}`)}</Text>
            <Text style={s.cell}>{fmt(cmp.avant[k], lang)}</Text>
            <Text style={s.cell}>{fmt(cmp.apres[k], lang)}</Text>
            <Text style={[s.cell, { fontWeight: '600' }]}>
              {cmp.ecarts[k] !== undefined ? signe(cmp.ecarts[k], lang) : '-'}
            </Text>
          </View>
        ))}
        <TexteEquilibre style={s.note}>{t('suivi.unites')}</TexteEquilibre>

        {saisie ? (
          <View style={{ marginTop: 12 }}>
            {MESURES.map((k) => (
              <View key={k} style={s.saisie}>
                <Text style={s.saisieNom}>{t(`suivi.m_${k}`)}</Text>
                <TextInput
                  value={saisie[k]}
                  onChangeText={(v) => setSaisie((o) => ({ ...o, [k]: v }))}
                  keyboardType="decimal-pad"
                  placeholder={t('suivi.cm')}
                  placeholderTextColor={C.faint}
                  style={s.champ}
                />
              </View>
            ))}
            <View style={s.boutons}>
              <Bouton
                petit
                label={t('suivi.enregistrer')}
                onPress={enregistrerSaisie}
                style={{ flex: 1, marginRight: ESPACE.m }}
              />
              <Bouton
                petit
                blanc
                label={t('suivi.annuler')}
                onPress={() => setSaisie(null)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : (
          <Bouton
            petit
            blanc
            icone="create-outline"
            label={t('suivi.saisirMesures')}
            onPress={ouvrirSaisie}
            style={{ marginTop: 12, alignSelf: 'flex-start' }}
          />
        )}
      </Carte>
    </View>
  );
}

const s = creerStyles(() => ({
  puce: {
    height: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: C.borderInput,
    backgroundColor: C.card,
    justifyContent: 'center',
    marginRight: 8,
  },
  puceOn: { backgroundColor: C.noir, borderColor: C.noir },
  puceTxt: { ...TYPO.boutonPetit, color: C.ink },
  photos: { flexDirection: 'row', marginTop: ESPACE.m, marginHorizontal: -6 },
  photoCadre: {
    flex: 1,
    aspectRatio: 3 / 4,
    marginHorizontal: 6,
    borderRadius: 12,
    backgroundColor: C.subtle,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { width: '100%', height: '100%' },
  sansPhoto: { fontSize: 13, color: C.muted, textAlign: 'center', paddingHorizontal: ESPACE.s },
  boutons: { flexDirection: 'row', marginTop: 12 },
  note: { fontSize: 12, color: C.muted, marginTop: ESPACE.s },
  tableTete: { flexDirection: 'row', paddingBottom: 8 },
  teteTxt: { fontSize: 12, color: C.muted, fontWeight: '600' },
  tableLigne: {
    flexDirection: 'row',
    paddingVertical: ESPACE.s,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
  },
  cellNom: { flex: 1.6, fontSize: 14, color: C.ink },
  cell: { flex: 1, fontSize: 14, color: C.ink, textAlign: 'right' },
  saisie: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  saisieNom: { flex: 1, fontWeight: '700', fontSize: 14, color: C.ink },
  champ: {
    width: 110,
    height: TAILLES.champ,
    borderWidth: 1,
    borderColor: C.borderInput,
    borderRadius: RAYON.champ,
    paddingHorizontal: 12,
    fontSize: 15,
    color: C.ink,
    backgroundColor: C.card,
    textAlign: 'right',
  },
}));
