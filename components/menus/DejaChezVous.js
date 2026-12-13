// « Ce que j'ai déjà » dans Ma semaine : carte d'une ligne (aliments du foyer, frigo MENUS_FRIDGE), feuille de
// choix rapide (recherche, aliments des menus de la semaine, aliments fréquents, bascule oui / non) et feuille
// « À acheter (n) » avant l'ajout à la liste : ce qui est déjà chez vous n'est pas ajouté (mais reste cochable).
// Le frigo n'est jamais vidé ici sans un geste du foyer ; ajouter à la liste n'y touche pas.
import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T } from './theme';
import { MARCHE, RAYON } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { Chip, Field, PrimaryButton, GhostButton } from './ui';
import { Sheet } from './Sheets';
import { IngredientThumb } from './RecipeVisual';
import { useMenus } from './MenusContext';
import useT from './useT';
import { norm } from '../../lib/menus/util';
import { lineTexts } from '../../lib/menus/lineText';
import { ALIMENTS_FREQUENTS, basculerAliment, cleBase, lignesCochees } from '../../lib/menus/dejaChezVous';

const PUCES_CARTE = 3; // aliments montrés sur la carte repliée (le reste en « +n »)
const MAX_RESULTATS = 12;
const MAX_MENUS = 16;

const nomSur = (texts, k) => {
  try {
    return (texts && texts.ingredientName && texts.ingredientName(k)) || k;
  } catch {
    return k;
  }
};

/** Carte repliée, une ligne : aliments déjà là en petites puces, ou invitation à les ajouter. */
export const DejaChezVousCarte = memo(function DejaChezVousCarte({ fridge, texts, onOpen, style }) {
  const t = useT();
  const liste = Array.isArray(fridge) ? fridge.filter((k) => typeof k === 'string' && k) : [];
  const vide = liste.length === 0;
  const montres = liste.slice(0, PUCES_CARTE);
  const reste = liste.length - montres.length;
  const titre = t('chezVous.titre', "Ce que j'ai déjà");
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onOpen}
      style={[s.carte, style]}
      accessibilityRole="button"
      accessibilityLabel={
        vide
          ? `${titre}. ${t('chezVous.vide', "Ajoutez ce que vous avez déjà : on l'utilise en premier")}`
          : `${titre} : ${liste.map((k) => nomSur(texts, k)).join(', ')}`
      }
    >
      <Ionicons name="basket-outline" size={18} color={T.brandDark} />
      {vide ? (
        <Text style={s.carteTxt} numberOfLines={2}>
          {t('chezVous.vide', "Ajoutez ce que vous avez déjà : on l'utilise en premier")}
        </Text>
      ) : (
        <View style={s.puces}>
          {montres.map((k) => (
            <View key={k} style={s.puce}>
              <Text style={s.puceTxt} numberOfLines={1}>{nomSur(texts, k)}</Text>
            </View>
          ))}
          {reste > 0 ? (
            <View style={s.puce}>
              <Text style={s.puceTxt} numberOfLines={1}>{`+${reste}`}</Text>
            </View>
          ) : null}
        </View>
      )}
      <View style={s.carteBtn}>
        <Ionicons name={vide ? 'add' : 'pencil'} size={14} color={T.ink} />
        <Text style={s.carteBtnTxt} numberOfLines={1}>
          {vide ? t('chezVous.ajouter', 'Ajouter') : t('chezVous.modifier', 'Modifier')}
        </Text>
      </View>
    </TouchableOpacity>
  );
});

/**
 * Feuille de choix : chaque puce bascule l'aliment (enregistré tout de suite, même stockage que Découvrir >
 * Frigo). Un aliment retiré reste affiché (éteint) jusqu'à la fermeture : un geste de trop se rattrape.
 * `menuKeys` : ingrédients des menus de la semaine (proposés en premier). `onRecompose` : facultatif.
 */
export const DejaChezVousFeuille = memo(function DejaChezVousFeuille({ menuKeys, onClose, onRecompose }) {
  const t = useT();
  const { fridge, setFridge, ingredients, texts } = useMenus();
  const [liste, setListe] = useState(() =>
    basculerAliment(Array.isArray(fridge) ? fridge : [], null)
  );
  const listeRef = useRef(liste);
  // aliments vus pendant l'ouverture (présents au départ ou touchés) : gardés à l'écran, allumés ou non
  const [vus, setVus] = useState(liste);
  const [change, setChange] = useState(false);
  const [q, setQ] = useState('');
  const ings = ingredients && typeof ingredients === 'object' ? ingredients : {};

  const basculer = useCallback(
    (k) => {
      const next = basculerAliment(listeRef.current, k);
      listeRef.current = next;
      setListe(next);
      setVus((v) => (v.includes(k) ? v : [...v, k]));
      setChange(true);
      try {
        const p = setFridge(next);
        if (p && p.catch) p.catch(() => {});
      } catch {
        /* écriture refusée : l'état à l'écran reste, nouvel essai au prochain geste */
      }
    },
    [setFridge]
  );

  // Noms normalisés calculés une fois à l'ouverture : la recherche ne relit que ce tableau.
  const index = useMemo(() => {
    const out = [];
    for (const k of Object.keys(ings)) {
      const ing = ings[k];
      if (!ing || ing.pantry) continue; // basiques du placard : déjà supposés là
      out.push({ k, n: norm(nomSur(texts, k)) });
    }
    return out;
  }, [ings, texts]);

  const resultats = useMemo(() => {
    const n = norm(q);
    if (n.length < 2) return [];
    const debut = [];
    const dedans = [];
    for (const e of index) {
      if (e.n.startsWith(n)) debut.push(e.k);
      else if (e.n.includes(n)) dedans.push(e.k);
      if (debut.length >= MAX_RESULTATS) break;
    }
    return debut.concat(dedans).slice(0, MAX_RESULTATS);
  }, [q, index]);

  const duMenu = useMemo(() => {
    const out = [];
    for (const raw of Array.isArray(menuKeys) ? menuKeys : []) {
      const k = cleBase(raw);
      if (!k || !ings[k] || ings[k].pantry || vus.includes(k) || out.includes(k)) continue;
      out.push(k);
      if (out.length >= MAX_MENUS) break;
    }
    return out;
  }, [menuKeys, ings, vus]);

  const frequents = useMemo(
    () => ALIMENTS_FREQUENTS.filter((k) => ings[k] && !vus.includes(k) && !duMenu.includes(k)),
    [ings, vus, duMenu]
  );

  const puce = (k) => (
    <Chip
      key={k}
      small
      icon={liste.includes(k) ? 'checkmark' : 'add'}
      label={nomSur(texts, k)}
      on={liste.includes(k)}
      onPress={() => basculer(k)}
    />
  );

  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.titre}>{t('chezVous.titre', "Ce que j'ai déjà")}</TexteEquilibre>
      <TexteEquilibre style={s.sous}>
        {t(
          'chezVous.sous',
          "Les plats qui les utilisent passent en premier, et ils ne sont pas ajoutés à vos courses."
        )}
      </TexteEquilibre>
      <Field
        value={q}
        onChangeText={setQ}
        placeholder={t('fridge.search')}
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={t('fridge.search')}
      />
      <ScrollView
        style={s.defile}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {q.trim().length >= 2 ? (
          resultats.length ? (
            <View style={s.wrap}>{resultats.map(puce)}</View>
          ) : (
            <Text style={s.aucun}>{t('chezVous.aucun', 'Aucun aliment trouvé.')}</Text>
          )
        ) : null}
        {vus.length ? (
          <>
            <Text style={s.section}>
              {t('chezVous.chezVous', { count: liste.length, defaultValue: 'Chez vous ({{count}})' })}
            </Text>
            <View style={s.wrap}>{vus.map(puce)}</View>
          </>
        ) : null}
        {duMenu.length ? (
          <>
            <Text style={s.section}>{t('chezVous.duMenu', 'Dans vos menus de la semaine')}</Text>
            <View style={s.wrap}>{duMenu.map(puce)}</View>
          </>
        ) : null}
        {frequents.length ? (
          <>
            <Text style={s.section}>{t('chezVous.frequents', 'Souvent à la maison')}</Text>
            <View style={s.wrap}>{frequents.map(puce)}</View>
          </>
        ) : null}
      </ScrollView>
      <View style={{ marginTop: 12 }}>
        <PrimaryButton icon="checkmark" label={t('chezVous.termine', 'Terminé')} onPress={onClose} />
        {change && onRecompose ? (
          <>
            <View style={{ height: 10 }} />
            <PrimaryButton
              soft
              icon="refresh"
              label={t('chezVous.recomposer', 'Recomposer la semaine avec ces aliments')}
              onPress={() => {
                onClose();
                onRecompose();
              }}
            />
          </>
        ) : null}
      </View>
    </Sheet>
  );
});

/**
 * Confirmation avant l'ajout : « À acheter (n) » tout coché, « Déjà chez vous (m) » replié et décoché (barré).
 * onConfirm(lignes) reçoit les lignes cochées, intactes (quantités et fusion faites par sendToList).
 */
export const AAcheterFeuille = memo(function AAcheterFeuille({ aAcheter, dejaLa, onClose, onConfirm }) {
  const t = useT();
  const { texts, lang } = useMenus();
  const achat = useMemo(() => (Array.isArray(aAcheter) ? aAcheter : []), [aAcheter]);
  const deja = useMemo(() => (Array.isArray(dejaLa) ? dejaLa : []), [dejaLa]);
  const [coches, setCoches] = useState(() => new Set(achat.map((l) => l.key)));
  const [ouvert, setOuvert] = useState(false);
  const qtyLabels = useMemo(
    () => ({ g: t('units.g'), kg: t('units.kg'), ml: t('units.ml'), l: t('units.l'), u: t('units.u') }),
    [t]
  );
  const basculer = (k) =>
    setCoches((c) => {
      const n = new Set(c);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const choisies = useMemo(() => lignesCochees(achat.concat(deja), coches), [achat, deja, coches]);
  const ligne = (l, barre) => {
    const on = coches.has(l.key);
    let qte = '';
    try {
      const lt = lineTexts(l, t, { lang, labels: qtyLabels });
      qte = lt.qtyText || '';
    } catch {
      qte = '';
    }
    return (
      <TouchableOpacity
        key={l.key}
        activeOpacity={0.8}
        onPress={() => basculer(l.key)}
        style={s.ligne}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
      >
        <View style={[s.boite, on && s.boiteOn]}>
          {on ? <Ionicons name="checkmark" size={14} color={MARCHE.surAccent} /> : null}
        </View>
        <IngredientThumb ingKey={cleBase(l.key)} style={{ marginLeft: 12 }} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text
            style={[s.ligneNom, barre && !on && s.barre]}
            numberOfLines={2}
          >
            {nomSur(texts, l.key)}
          </Text>
          {barre && !on ? (
            <Text style={s.ligneQte} numberOfLines={1}>{t('chezVous.dejaLa', 'Déjà chez vous')}</Text>
          ) : qte ? (
            <Text style={s.ligneQte} numberOfLines={1}>{qte}</Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.titre}>
        {t('chezVous.aAcheter', { count: achat.length, defaultValue: 'À acheter ({{count}})' })}
      </TexteEquilibre>
      <ScrollView style={s.defileLong} showsVerticalScrollIndicator={false}>
        {achat.length ? (
          achat.map((l) => ligne(l, false))
        ) : (
          <TexteEquilibre style={s.aucun}>
            {t('chezVous.rienAAcheter', 'Vous avez déjà tout ce qu’il faut pour ces menus.')}
          </TexteEquilibre>
        )}
        {deja.length ? (
          <>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setOuvert((o) => !o)}
              style={s.replier}
              accessibilityRole="button"
              accessibilityState={{ expanded: ouvert }}
            >
              <Text style={s.replierTxt} numberOfLines={1}>
                {t('chezVous.dejaChezVous', {
                  count: deja.length,
                  defaultValue: 'Déjà chez vous ({{count}})',
                })}
              </Text>
              <Ionicons name={ouvert ? 'chevron-up' : 'chevron-down'} size={18} color={T.muted} />
            </TouchableOpacity>
            {ouvert ? deja.map((l) => ligne(l, true)) : null}
          </>
        ) : null}
      </ScrollView>
      <View style={{ marginTop: 12 }}>
        <PrimaryButton
          icon="cart"
          label={t('chezVous.ajouterN', {
            count: choisies.length,
            defaultValue: 'Ajouter {{count}} articles à ma liste',
          })}
          disabled={choisies.length === 0}
          onPress={() => onConfirm(choisies)}
        />
        <GhostButton label={t('common.cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

const s = creerStyles(() => ({
  carte: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginTop: 8,
  },
  // vide : l'invitation tient sur deux lignes (jamais coupée, même en allemand ou en russe)
  carteTxt: { flex: 1, fontSize: 13, lineHeight: 17, fontWeight: '600', color: T.ink, marginHorizontal: 10 },
  puces: { flex: 1, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', marginHorizontal: 8 },
  puce: {
    flexShrink: 1,
    maxWidth: 110,
    backgroundColor: T.brandSoft,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginRight: 6,
  },
  puceTxt: { fontSize: 13, fontWeight: '600', color: T.brandDark },
  carteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: MARCHE.card,
    paddingHorizontal: 10,
  },
  carteBtnTxt: { fontSize: 13, fontWeight: '600', color: T.ink, marginLeft: 4 },
  titre: { fontSize: 20, fontWeight: '700', color: T.ink },
  sous: { fontSize: 14, color: T.muted, marginTop: 4, marginBottom: 12, lineHeight: 20 },
  defile: { maxHeight: 340, marginTop: 4 },
  defileLong: { maxHeight: 400, marginTop: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  section: { fontSize: 14, fontWeight: '600', color: T.ink, marginTop: 14 },
  aucun: { fontSize: 14, color: T.muted, marginTop: 12, lineHeight: 20, textAlign: 'center' },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 6 },
  boite: {
    width: 26,
    height: 26,
    borderRadius: 13,
    flexShrink: 0,
    borderWidth: 2,
    borderColor: MARCHE.caseVide,
    backgroundColor: T.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boiteOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  ligneNom: { fontSize: 16, fontWeight: '600', color: T.ink },
  ligneQte: { fontSize: 13, color: T.muted, marginTop: 2 },
  barre: { textDecorationLine: 'line-through', color: T.muted },
  replier: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: T.border,
  },
  replierTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: T.ink },
}));
