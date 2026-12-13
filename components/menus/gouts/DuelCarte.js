// « Ce soir, A ou B ? » : deux plats côte à côte, une touche suffit pour apprendre vos goûts.
// Au plus une fois par jour, × le ferme pour la journée (pause d'une semaine après 3 refus de suite).
// Rien n'est changé dans la semaine : le choix nourrit seulement le moteur de goûts.
import React, { memo, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { MARCHE, RAYON, TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import RecipeVisual from '../RecipeVisual';
import useT from '../useT';
import { duelSuivant, enregistrerDuel, passerDuel } from './api';
import { lireEtatDuel, ecrireEtatDuel } from './stockage';
import { duelAujourdhui, apresDuel, idDuel } from './logique';

const MERCI_MS = 1500;

function DuelCarte({ ctx, recipeById, texts, ingredients, style }) {
  const t = useT();
  const [duel, setDuel] = useState(null); // { a, b } recettes
  const [merci, setMerci] = useState(false);
  const etat = useRef(null);
  const fait = useRef(false);
  // contexte relu à l'ouverture seulement : le duel ne change pas pendant qu'on le regarde
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const pret = !!recipeById;
  useEffect(() => {
    if (!pret) return undefined;
    let vivant = true;
    (async () => {
      try {
        const e = await lireEtatDuel();
        etat.current = e;
        if (!vivant || !duelAujourdhui(e, Date.now())) return;
        const d = await duelSuivant(ctxRef.current);
        if (!vivant || !d) return;
        const a = recipeById.get(idDuel(d.a));
        const b = recipeById.get(idDuel(d.b));
        if (a && b && a.id !== b.id) setDuel({ a, b });
      } catch {}
    })();
    return () => {
      vivant = false;
    };
  }, [pret, recipeById]);
  useEffect(() => {
    if (!merci) return undefined;
    const id = setTimeout(() => setDuel(null), MERCI_MS);
    return () => clearTimeout(id);
  }, [merci]);
  if (!duel) return null;
  const choisir = (g, p) => {
    if (fait.current) return;
    fait.current = true;
    setMerci(true);
    enregistrerDuel(g.id, p.id).catch(() => {});
    ecrireEtatDuel(apresDuel(etat.current, 'choisi', Date.now())).catch(() => {});
  };
  const fermer = () => {
    if (!fait.current) {
      fait.current = true;
      ecrireEtatDuel(apresDuel(etat.current, 'ignore', Date.now())).catch(() => {});
      // paire fermée sans choix : elle ne revient pas tout de suite
      if (duel && duel.a && duel.b) passerDuel(duel.a.id, duel.b.id).catch(() => {});
    }
    setDuel(null);
  };
  const titreDe = (r) => (r.custom ? r.title : texts.recipeTitle(r.id));
  const cote = (r, autre) => (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => choisir(r, autre)}
      disabled={merci}
      style={s.cote}
      accessibilityRole="button"
      accessibilityLabel={titreDe(r)}
    >
      <RecipeVisual recipe={r} ingredients={ingredients} height={64} round />
      <Text style={s.coteTitre} numberOfLines={3}>
        {titreDe(r)}
      </Text>
    </TouchableOpacity>
  );
  return (
    <View style={[s.carte, style]}>
      <View style={s.tete}>
        <Text style={s.titre} numberOfLines={1}>
          {merci ? t('gouts.duel.merci', 'Merci, on retient vos goûts') : t('gouts.duel.titre', 'Ce soir, A ou B ?')}
        </Text>
        <TouchableOpacity
          onPress={fermer}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={s.fermer}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        >
          <Ionicons name="close" size={18} color={T.muted} />
        </TouchableOpacity>
      </View>
      {merci ? null : (
        <Text style={s.sous} numberOfLines={2}>
          {t('gouts.duel.sous', 'Une touche : vos prochains menus vous ressembleront plus.')}
        </Text>
      )}
      <View style={[s.rangee, merci && { opacity: 0.5 }]}>
        {cote(duel.a, duel.b)}
        <Text style={s.ou}>{t('gouts.duel.ou', 'ou')}</Text>
        {cote(duel.b, duel.a)}
      </View>
    </View>
  );
}

export default memo(DuelCarte);

const s = creerStyles(() => ({
  carte: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    padding: 12,
    marginBottom: 12,
  },
  tete: { flexDirection: 'row', alignItems: 'center' },
  titre: { flex: 1, ...TYPO.corpsGras, color: T.ink },
  fermer: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  sous: { ...TYPO.detail, color: T.muted, marginTop: 2 },
  // deux choix de même hauteur, titres jamais coupés (3 lignes au plus)
  rangee: { flexDirection: 'row', alignItems: 'stretch', marginTop: 10 },
  cote: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.second,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  coteTitre: { ...TYPO.detail, fontWeight: '600', color: T.ink, textAlign: 'center', marginTop: 6 },
  ou: { ...TYPO.detail, color: T.muted, marginHorizontal: 8, alignSelf: 'center' },
}));
