// « Photographier mon repas » : photo, aliments reconnus (grammes et kcal modifiables), total, note de qualité,
// puis « Ajouter à mes repas du jour » (repas libre du suivi). Sans Pearl One : carte d'abonnement.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { RAYON } from '../../ui/marche';
import Feuille from '../demander/Feuille';
import Bouton from '../demander/Bouton';
import useT from '../useT';
import usePhotoIA from './usePhotoIA';
import { PopupFormulesHost } from '../pearlOne/PopupFormules';
import { Mention, CarteAbonnement, ChoixPhoto, Analyse, MessageErreur, MessageRefus } from './Commun';
import {
  lignesRepas,
  changerGrammes,
  changerKcal,
  totalRepas,
  repasDepuisLignes,
} from '../../../services/photoIA';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const fmt = (n, lang) =>
  Number(n).toLocaleString(lang || 'fr', { minimumFractionDigits: 0, maximumFractionDigits: 1 });

function Resultat({ donnees, langue, onAjouter, onRecommencer }) {
  const t = useT();
  const [lignes, setLignes] = useState(() => lignesRepas(donnees.aliments));
  const total = useMemo(() => totalRepas(lignes), [lignes]);
  const maj = (id, fn) => setLignes((l) => l.map((x) => (x.id === id ? fn(x) : x)));
  const titre =
    lignes
      .map((l) => l.nom)
      .slice(0, 3)
      .join(', ')
      .slice(0, 60) || t('photo.titreParDefaut');
  const repas = repasDepuisLignes(lignes, titre);
  const q = donnees.qualite || {};

  return (
    <View>
      {lignes.length === 0 ? <TexteEquilibre style={s.texte}>{t('photo.aucunAliment')}</TexteEquilibre> : null}
      {lignes.map((l) => (
        <View key={l.id} style={s.ligne}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={s.nom} numberOfLines={2}>
              {l.nom}
            </Text>
            {l.confiance !== null && l.confiance < 0.5 ? (
              <Text style={s.aVerifier}>{t('photo.aVerifier')}</Text>
            ) : null}
          </View>
          <TextInput
            value={String(l.grammes || '')}
            onChangeText={(v) => maj(l.id, (x) => changerGrammes(x, v))}
            keyboardType="number-pad"
            maxLength={5}
            style={s.champ}
            accessibilityLabel={t('photo.grammesDe', { nom: l.nom })}
          />
          <Text style={s.unite} numberOfLines={1}>{t('photo.g')}</Text>
          <TextInput
            value={String(l.kcal || '')}
            onChangeText={(v) => maj(l.id, (x) => changerKcal(x, v))}
            keyboardType="number-pad"
            maxLength={5}
            style={s.champ}
            accessibilityLabel={t('photo.kcalDe', { nom: l.nom })}
          />
          <Text style={s.unite} numberOfLines={1}>{t('photo.kcal')}</Text>
          <TouchableOpacity
            onPress={() => setLignes((x) => x.filter((y) => y.id !== l.id))}
            accessibilityRole="button"
            accessibilityLabel={t('photo.retirerAliment', { nom: l.nom })}
            hitSlop={{ top: 13, bottom: 13, left: 13, right: 13 }}
            style={{ marginLeft: 8, flexShrink: 0 }}
          >
            <Ionicons name="close" size={18} color={T.faint} />
          </TouchableOpacity>
        </View>
      ))}

      {lignes.length ? (
        <View style={s.total}>
          <Text style={s.totalTitre}>{t('photo.total')}</Text>
          <Text style={s.totalValeur} numberOfLines={1}>{t('photo.totalKcal', { n: fmt(total.kcal, langue) })}</Text>
          <Text style={s.texteMuet}>
            {t('photo.totalMacros', {
              prot: fmt(total.proteines, langue),
              gluc: fmt(total.glucides, langue),
              lip: fmt(total.lipides, langue),
            })}
          </Text>
        </View>
      ) : null}

      {q.note ? (
        <View style={s.qualite}>
          <Text style={s.totalTitre}>{t('photo.qualite')}</Text>
          <Text style={s.texte}>{t('photo.noteSur10', { n: q.note })}</Text>
          {q.commentaire ? <TexteEquilibre style={s.texteMuet}>{q.commentaire}</TexteEquilibre> : null}
        </View>
      ) : null}

      {lignes.length ? <TexteEquilibre style={s.texteMuet}>{t('photo.estimation')}</TexteEquilibre> : null}
      <Mention />
      <View style={s.actions}>
        <Bouton
          icon="add"
          label={t('photo.ajouterRepas')}
          disabled={!repas}
          onPress={() => repas && onAjouter(repas)}
        />
        <Bouton
          blanc
          icon="camera-outline"
          label={t('photo.refaire')}
          onPress={onRecommencer}
          style={{ marginLeft: 12 }}
        />
      </View>
    </View>
  );
}

/** onAjouter(repas libre) enregistre dans le suivi ; onSaisieManuelle ouvre la saisie habituelle. */
export default function RepasPhoto({
  visible,
  onClose,
  langue,
  membre,
  onAjouter,
  onSaisieManuelle,
}) {
  const t = useT();
  const { etat, lancer, reinitialiser, reessayer } = usePhotoIA('repas', langue);
  useEffect(() => {
    if (!visible) reinitialiser();
  }, [visible, reinitialiser]);
  const saisie = onSaisieManuelle
    ? () => {
        onClose();
        onSaisieManuelle();
      }
    : null;
  const ajouter = (repas) => {
    onAjouter(repas);
    onClose();
  };
  const abonnement = !membre || (etat.phase === 'erreur' && etat.raison === 'pearl_one_requis');

  return (
    <Feuille clavier visible={visible} onClose={onClose} titre={t('photo.titreRepas')}>
      <PopupFormulesHost />
      <View style={{ paddingBottom: 6 }}>
        {abonnement ? (
          <CarteAbonnement texte={t('photo.abonnementRepas')} onSaisie={saisie} />
        ) : etat.phase === 'envoi' ? (
          <Analyse />
        ) : etat.phase === 'refus' ? (
          <MessageRefus
            mode="repas"
            reponse={etat.reponse}
            onReprendre={reinitialiser}
            onSaisie={saisie}
          />
        ) : etat.phase === 'ok' ? (
          <Resultat
            donnees={etat.donnees}
            langue={langue}
            onAjouter={ajouter}
            onRecommencer={reinitialiser}
          />
        ) : etat.phase === 'erreur' ? (
          <MessageErreur raison={etat.raison} onReessayer={reessayer} onSaisie={saisie} />
        ) : (
          <View>
            <TexteEquilibre style={s.texte}>{t('photo.aideRepas')}</TexteEquilibre>
            <View style={{ marginTop: 4 }}>
              <ChoixPhoto onChoix={lancer} />
            </View>
            <Mention />
          </View>
        )}
      </View>
    </Feuille>
  );
}

const s = creerStyles(() => ({
  texte: { fontSize: 14, lineHeight: 20, color: T.ink },
  texteMuet: { fontSize: 12.5, lineHeight: 18, color: T.muted, marginTop: 4 },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: T.border,
  },
  nom: { fontSize: 15, color: T.ink },
  aVerifier: { fontSize: 11.5, color: T.muted, marginTop: 2 },
  champ: {
    width: 56,
    height: 44,
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
    borderWidth: 1,
    borderColor: T.borderInput,
    borderRadius: RAYON.champ,
    textAlign: 'center',
    fontSize: 14,
    color: T.ink,
    backgroundColor: T.card,
    paddingVertical: 0,
  },
  unite: { fontSize: 12, color: T.muted, marginLeft: 4, marginRight: 4, width: 28 },
  total: { marginTop: 16 },
  totalTitre: {
    fontSize: 12,
    fontWeight: '700',
    color: T.muted,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  totalValeur: { fontSize: 22, color: T.ink, marginTop: 2, fontVariant: ['tabular-nums'] },
  qualite: { marginTop: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 16 },
}));
