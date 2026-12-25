// « Photographier mon frigo » (barre Demander des recettes) : photo, ingrédients reconnus (modifiables), puis
// recherche « avec ce que j'ai » dans le moteur local, ou ajout à MENUS_FRIDGE. Sans Pearl One : carte d'abonnement.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { RAYON, TAILLES } from '../../ui/marche';
import Feuille from '../demander/Feuille';
import Bouton from '../demander/Bouton';
import LignesRecettes from '../demander/LignesRecettes';
import useT from '../useT';
import usePhotoIA from './usePhotoIA';
import { PopupFormulesHost } from '../pearlOne/PopupFormules';
import { lireDroitsPearlOne } from '../../../services/pearlOne';
import { Mention, CarteAbonnement, ChoixPhoto, Analyse, MessageErreur, MessageRefus } from './Commun';
import { clesDepuisNoms, recettesAvecIngredients } from '../../../lib/menus/demanderRecettes';
import { freeKeyOf } from '../../../lib/menus/myRecipes';
import { norm } from '../../../lib/menus/util';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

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
    return r;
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
    const { cles, groupes } = resoudre();
    setFait({});
    try {
      if (!cles.length) throw new Error('aucun');
      setRecettes(recettesAvecIngredients(cles, contexte(), groupes));
    } catch {
      setRecettes({ cle: 'rep.frigoRien', params: {}, actions: [], meta: {}, vide: true });
    }
  };
  // Ingrédients reconnus : les recettes viennent tout de suite, sans autre appui.
  const chercherRef = useRef(chercher);
  chercherRef.current = chercher;
  useEffect(() => {
    if (!donnees.ingredients.length) return undefined;
    const id = setTimeout(() => chercherRef.current(), 50); // laisse la liste s'afficher avant le calcul
    return () => clearTimeout(id);
  }, [donnees]);
  const ajouterFrigo = async () => {
    if (ajoute) return;
    const r = resoudre();
    // Noms hors catalogue : gardés au frigo comme aliments libres (ignorés seulement pour la recherche).
    const cles = [...r.cles, ...r.inconnus.filter((n) => norm(n)).map(freeKeyOf)];
    if (!cles.length) {
      setRecettes({ cle: 'rep.frigoRien', params: {}, actions: [], meta: {}, vide: true });
      return;
    }
    setAjoute(true);
    try {
      const actuel = Array.isArray(fridge) ? fridge : [];
      await setFridge([...new Set([...actuel, ...cles])], { rajoutes: cles });
    } catch {
      setAjoute(false);
    }
  };

  return (
    <View>
      {lignes.length === 0 ? <TexteEquilibre style={s.texte}>{t('photo.aucunIngredient')}</TexteEquilibre> : null}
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
            hitSlop={{ top: 13, bottom: 13, left: 13, right: 13 }}
            style={{ marginLeft: 10, flexShrink: 0 }}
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
        style={{ alignSelf: 'flex-start', marginTop: 12 }}
      />
      {inconnus > 0 ? <TexteEquilibre style={s.texteMuet}>{t('photo.inconnus')}</TexteEquilibre> : null}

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
          style={{ marginLeft: 12 }}
        />
      </View>

      {recettes ? (
        <View style={{ marginTop: 16 }}>
          <TexteEquilibre style={s.texte}>{t(`demander.${recettes.cle}`, recettes.params || {})}</TexteEquilibre>
          {recettes.vide ? null : (
            <View style={{ marginTop: 12 }}>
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
        style={{ marginTop: 16, alignSelf: 'flex-start' }}
      >
        <Text style={s.lien} numberOfLines={1}>{t('photo.refaire')}</Text>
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
  const { etat, lancer, reinitialiser, reessayer } = usePhotoIA('frigo', langue);
  useEffect(() => {
    if (!visible) reinitialiser();
  }, [visible, reinitialiser]);
  // Abonnement pris (ou offert) depuis la dernière lecture : statut relu à l'ouverture, sans le cache de 6 h.
  const membreRef = useRef(membre);
  membreRef.current = membre;
  useEffect(() => {
    if (visible && !membreRef.current) lireDroitsPearlOne({ forcer: true }).catch(() => null);
  }, [visible]);
  const abonnement = !membre || (etat.phase === 'erreur' && etat.raison === 'pearl_one_requis');

  return (
    <Feuille clavier visible={visible} onClose={onClose} titre={t('photo.titreFrigo')}>
      <PopupFormulesHost />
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
          <MessageErreur raison={etat.raison} onReessayer={reessayer} />
        ) : (
          <View>
            <TexteEquilibre style={s.texte}>{t('photo.aideFrigo')}</TexteEquilibre>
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
  texteMuet: { fontSize: 12.5, lineHeight: 18, color: T.muted, marginTop: 12 },
  ligne: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  champ: {
    flex: 1,
    height: TAILLES.champ,
    borderWidth: 1,
    borderColor: T.borderInput,
    borderRadius: RAYON.champ,
    paddingHorizontal: 16,
    fontSize: 15,
    color: T.ink,
    backgroundColor: T.card,
    paddingVertical: 0,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 16 },
  lien: { fontSize: 13, fontWeight: '600', color: T.brand, textDecorationLine: 'underline' },
}));
