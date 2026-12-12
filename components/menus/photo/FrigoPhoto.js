// « Photographier mon frigo » (barre Demander des recettes) : photo, ingrédients reconnus (modifiables), puis
// recherche « avec ce que j'ai » dans le moteur local, ou ajout à MENUS_FRIDGE. Sans Pearl One : carte d'abonnement.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import Feuille from '../demander/Feuille';
import Bouton from '../demander/Bouton';
import LignesRecettes from '../demander/LignesRecettes';
import useT from '../useT';
import usePhotoIA from './usePhotoIA';
import { Mention, CarteAbonnement, ChoixPhoto, Analyse, MessageErreur, MessageRefus } from './Commun';
import { clesDepuisNoms, recettesAvecIngredients } from '../../../lib/menus/demanderRecettes';

const MAX_LIGNES = 40;

function Resultat({ donnees, lexique, noms, contexte, fridge, setFridge, onVoir, onRecommencer }) {
  const t = useT();
  const compteur = useRef(0);
  const nouvelle = (nom) => ({ id: `i${compteur.current++}`, nom });
  const [lignes, setLignes] = useState(() => donnees.ingredients.map((x) => nouvelle(x.nom)));
  const [recettes, setRecettes] = useState(null); // { cle, params, actions, meta, vide }
  const [ajoute, setAjoute] = useState(false);
  const [fait, setFait] = useState({});

  const [inconnus, setInconnus] = useState(0);
  const remplies = lignes.some((l) => l.nom.trim());
  // Correspondance avec le catalogue : calculée à l'action (le calcul n'est pas fait à chaque lettre).
  const resoudre = () => {
    const r = clesDepuisNoms(
      lignes.map((l) => l.nom),
      { lexique, ingredients: noms() }
    );
    setInconnus(r.inconnus.length);
    return r.cles;
  };
  const maj = (id, nom) => {
    setRecettes(null);
    setAjoute(false);
    setInconnus(0);
    setLignes((l) => l.map((x) => (x.id === id ? { ...x, nom } : x)));
  };
  const retirer = (id) => {
    setRecettes(null);
    setAjoute(false);
    setLignes((l) => l.filter((x) => x.id !== id));
  };
  const plus = () => lignes.length < MAX_LIGNES && setLignes((l) => [...l, nouvelle('')]);

  const chercher = () => {
    const cles = resoudre();
    setFait({});
    try {
      if (!cles.length) throw new Error('aucun');
      setRecettes(recettesAvecIngredients(cles, contexte()));
    } catch {
      setRecettes({ cle: 'rep.frigoRien', params: {}, actions: [], meta: {}, vide: true });
    }
  };
  const ajouterFrigo = async () => {
    if (ajoute) return;
    const cles = resoudre();
    if (!cles.length) {
      setRecettes({ cle: 'rep.frigoRien', params: {}, actions: [], meta: {}, vide: true });
      return;
    }
    setAjoute(true);
    try {
      const actuel = Array.isArray(fridge) ? fridge : [];
      await setFridge([...new Set([...actuel, ...cles])]);
    } catch {
      setAjoute(false);
    }
  };

  return (
    <View>
      {lignes.length === 0 ? <Text style={s.texte}>{t('photo.aucunIngredient')}</Text> : null}
      {lignes.map((l) => (
        <View key={l.id} style={s.ligne}>
          <TextInput
            value={l.nom}
            onChangeText={(v) => maj(l.id, v)}
            placeholder={t('photo.nomIngredient')}
            placeholderTextColor={T.faint}
            maxLength={60}
            style={s.champ}
            accessibilityLabel={t('photo.nomIngredient')}
          />
          <TouchableOpacity
            onPress={() => retirer(l.id)}
            accessibilityRole="button"
            accessibilityLabel={t('photo.retirerIngredient', { nom: l.nom })}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={{ marginLeft: 10 }}
          >
            <Ionicons name="close" size={18} color={T.faint} />
          </TouchableOpacity>
        </View>
      ))}
      <Bouton
        blanc
        icon="add"
        label={t('photo.ajouterIngredient')}
        onPress={plus}
        style={{ alignSelf: 'flex-start', marginTop: 10 }}
      />
      {inconnus > 0 ? <Text style={s.texteMuet}>{t('photo.inconnus')}</Text> : null}

      <View style={s.actions}>
        <Bouton
          icon="search"
          label={t('photo.trouverRecettes')}
          disabled={!remplies}
          onPress={chercher}
        />
        <Bouton
          blanc
          icon={ajoute ? 'checkmark' : 'basket-outline'}
          label={ajoute ? t('photo.frigoAjoute') : t('photo.ajouterFrigo')}
          disabled={!remplies || ajoute}
          onPress={ajouterFrigo}
          style={{ marginLeft: 10 }}
        />
      </View>

      {recettes ? (
        <View style={{ marginTop: 16 }}>
          <Text style={s.texte}>{t(`demander.${recettes.cle}`, recettes.params || {})}</Text>
          {recettes.vide ? null : (
            <View style={{ marginTop: 10 }}>
              <LignesRecettes
                actions={recettes.actions}
                meta={recettes.meta}
                fait={fait}
                marquerFait={(cle) => setFait((f) => ({ ...f, [cle]: true }))}
                onVoir={onVoir}
              />
            </View>
          )}
        </View>
      ) : null}

      <Mention />
      <TouchableOpacity
        onPress={onRecommencer}
        accessibilityRole="button"
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        style={{ marginTop: 14, alignSelf: 'flex-start' }}
      >
        <Text style={s.lien}>{t('photo.refaire')}</Text>
      </TouchableOpacity>
    </View>
  );
}

/**
 * lexique : construireLexique(t) ; noms() : [{key, name}] des ingrédients dans la langue ; contexte() : contexte du
 * moteur local (avec `base`) ; fridge / setFridge : MENUS_FRIDGE ; onOpenRecipe(id) ouvre la fiche d'une recette.
 */
export default function FrigoPhoto({
  visible,
  onClose,
  langue,
  membre,
  lexique,
  noms,
  contexte,
  fridge,
  setFridge,
  onOpenRecipe,
}) {
  const t = useT();
  const { etat, lancer, reinitialiser } = usePhotoIA('frigo', langue);
  useEffect(() => {
    if (!visible) reinitialiser();
  }, [visible, reinitialiser]);
  const abonnement = !membre || (etat.phase === 'erreur' && etat.raison === 'pearl_one_requis');

  return (
    <Feuille clavier visible={visible} onClose={onClose} titre={t('photo.titreFrigo')}>
      <View style={{ paddingBottom: 6 }}>
        {abonnement ? (
          <CarteAbonnement texte={t('photo.abonnementFrigo')} />
        ) : etat.phase === 'envoi' ? (
          <Analyse />
        ) : etat.phase === 'refus' ? (
          <MessageRefus mode="frigo" reponse={etat.reponse} onReprendre={reinitialiser} />
        ) : etat.phase === 'ok' ? (
          <Resultat
            donnees={etat.donnees}
            lexique={lexique}
            noms={noms}
            contexte={contexte}
            fridge={fridge}
            setFridge={setFridge}
            onVoir={
              onOpenRecipe
                ? (id) => {
                    onClose();
                    onOpenRecipe(id);
                  }
                : null
            }
            onRecommencer={reinitialiser}
          />
        ) : etat.phase === 'erreur' ? (
          <MessageErreur raison={etat.raison} onReessayer={reinitialiser} />
        ) : (
          <View>
            <Text style={s.texte}>{t('photo.aideFrigo')}</Text>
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

const s = StyleSheet.create({
  texte: { fontSize: 14, lineHeight: 20, color: T.ink },
  texteMuet: { fontSize: 12.5, lineHeight: 18, color: T.muted, marginTop: 10 },
  ligne: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  champ: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: T.borderInput,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 15,
    color: T.ink,
    backgroundColor: T.card,
    paddingVertical: 0,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 16 },
  lien: { fontSize: 13, color: T.muted, textDecorationLine: 'underline' },
});
