// Barre « Demander » : champ + suggestions + feuille de résultats. Les deux domaines (recettes, muscu) fournissent
// leurs fonctions (local, ia) et leurs lignes ; ce composant gère le déroulé, les états et la fermeture.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { T } from '../theme';
import { ErrorBox } from '../ui';
import { ouvrirPopupFormules } from '../../../services/pearlOne';
import useT from '../useT';
import Barre from './Barre';
import Feuille from './Feuille';
import useDemande from './useDemande';
import { PopupFormulesHost } from '../pearlOne/PopupFormules';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

/** Texte de la réponse : celui de l'IA, sinon la phrase locale traduite. */
export const texteReponse = (resultat, t) =>
  resultat.texte || (resultat.cle ? t(`demander.${resultat.cle}`, resultat.params) : '');

export default function Demander({
  domaine,
  placeholder,
  suggestions,
  local,
  ia,
  langue,
  membre,
  masque,
  onPhoto,
  rendreLignes,
  style,
  valeur,
  onChangeValeur,
  icone,
  onOuvert,
  sombre,
  titreIdees,
}) {
  const t = useT();
  const { etat, lancer, fermer, reessayer } = useDemande({ domaine, local, ia, langue, membre });
  // Résultats déjà appliqués (boutons « Ajouté ») : gardés ici, la feuille peut se masquer un instant.
  // marquerFait(cle, false) : application annulée (« Annuler » d'une commande rapide).
  const [fait, setFait] = useState({});
  const marquerFait = useCallback(
    (cle, oui = true) =>
      setFait((f) => {
        if (oui) return { ...f, [cle]: true };
        const n = { ...f };
        delete n[cle];
        return n;
      }),
    []
  );
  // Feuille de résultats ouverte ou non, pour la feuille parente (séance sur mesure) : elle s'efface
  // dessous, et se ferme aussi quand on referme des résultats appliqués (onOuvert(false, true)).
  // Prévenue seulement quand l'état change (rappel lu par référence : un nouveau rappel ne relance rien).
  const ouvert = !!etat;
  const faitRef = useRef(fait);
  faitRef.current = fait;
  const onOuvertRef = useRef(onOuvert);
  onOuvertRef.current = onOuvert;
  useEffect(() => {
    if (onOuvertRef.current) onOuvertRef.current(ouvert, !ouvert && Object.keys(faitRef.current).length > 0);
  }, [ouvert]);
  const envoyer = useCallback(
    (q) => {
      setFait({});
      lancer(q);
    },
    [lancer]
  );
  const ouvrirAbonnement = useCallback(() => ouvrirPopupFormules('ia'), []);
  const r = etat && etat.phase === 'ok' ? etat.resultat : null;
  return (
    <View style={style}>
      <Barre
        placeholder={placeholder}
        suggestions={suggestions}
        onSubmit={envoyer}
        onPhoto={onPhoto}
        valeur={valeur}
        onChangeValeur={onChangeValeur}
        icone={icone}
        sombre={sombre}
        titreIdees={titreIdees}
      />
      <Feuille visible={!!etat && !masque} onClose={fermer} titre={etat ? etat.question : ''}>
        <PopupFormulesHost />
        {etat && etat.phase === 'charge' ? (
          <View style={s.centre}>
            <ActivityIndicator size="small" color={T.ink} />
            <Text style={s.muet}>{t('demander.chargement')}</Text>
          </View>
        ) : null}
        {etat && etat.phase === 'erreur' ? (
          <ErrorBox
            text={t('demander.erreur')}
            onRetry={reessayer}
            retryLabel={t('demander.reessayer')}
          />
        ) : null}
        {r ? (
          <View style={{ paddingBottom: 6 }}>
            <View style={s.entete}>
              {r.source === 'ia' ? (
                <View style={s.badge}>
                  <Text style={s.badgeTxt}>Pearl One</Text>
                </View>
              ) : null}
              <TexteEquilibre style={s.reponse}>{texteReponse(r, t)}</TexteEquilibre>
              {/* Transparence IA : mention discrète sous les seules réponses générées par l'IA. */}
              {r.source === 'ia' ? (
                <Text style={s.mentionIa}>{t('demander.mentionIa', 'Réponse générée par une IA, à vérifier')}</Text>
              ) : null}
            </View>
            {r.avertir ? <TexteEquilibre style={s.avert}>{t('demander.rep.avertDouleur')}</TexteEquilibre> : null}
            {r.vide ? null : rendreLignes({ resultat: r, fait, marquerFait, fermer })}
            {r.note === 'quota' || r.note === 'hors' ? (
              <TexteEquilibre style={s.note}>{t(`demander.note.${r.note}`)}</TexteEquilibre>
            ) : null}
            {r.note === 'upsell' ? (
              <TouchableOpacity
                onPress={ouvrirAbonnement}
                accessibilityRole="link"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={{ marginTop: 16 }}
              >
                <TexteEquilibre style={s.upsell}>{t('demander.upsell')}</TexteEquilibre>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </Feuille>
    </View>
  );
}

const s = creerStyles(() => ({
  centre: { alignItems: 'center', paddingVertical: 28 },
  muet: { marginTop: 12, fontSize: 13, color: T.muted },
  entete: { marginBottom: 12 },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 8,
  },
  badgeTxt: { fontSize: 11, fontWeight: '700', color: T.ink, letterSpacing: 0.3 },
  reponse: { fontSize: 15, lineHeight: 21, color: T.ink },
  mentionIa: { marginTop: 6, fontSize: 11.5, lineHeight: 16, color: T.muted },
  avert: { fontSize: 12.5, lineHeight: 18, color: T.muted, marginBottom: 12 },
  note: { fontSize: 12.5, lineHeight: 18, color: T.muted, marginTop: 16 },
  upsell: { fontSize: 13, fontWeight: '600', color: T.brand, textDecorationLine: 'underline' },
}));
