// « Ce que j'ai déjà » (Ma semaine, Découvrir) : carte d'une ligne (aliments du foyer, frigo MENUS_FRIDGE), feuille
// du garde-manger réuni (recherche, aliments des menus, fréquents, « Cette semaine » ou « Toujours », vue « Mon
// frigo et placards ») et feuille « À acheter (n) » rangée par rayon avec son total avant l'ajout à la liste :
// ce qui est déjà chez vous n'est pas ajouté (mais reste cochable).
// Le frigo n'est jamais vidé ici sans un geste du foyer ; ajouter à la liste n'y touche pas.
import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T } from './theme';
import { MARCHE, RAYON, rondNav, ICONE_NAV } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { Chip, Field, PrimaryButton, GhostButton } from './ui';
import { Sheet } from './Sheets';
import { IngredientThumb } from './RecipeVisual';
import { useMenus } from './MenusContext';
import useT from './useT';
import { Repli, useClavierOuvert } from '../../utils/suivreClavier';
import { norm } from '../../lib/menus/util';
import { lineTexts } from '../../lib/menus/lineText';
import {
  cleBase,
  lignesCochees,
  sectionsChezVous,
  gardeManger,
  etatAliment,
  poserEtat,
  ETAT_SEMAINE,
  ETAT_TOUJOURS,
} from '../../lib/menus/dejaChezVous';
import { grouperParRayon, totalCoche } from '../../lib/menus/coursesFoyer';
import { formatEur } from '../../lib/menus/pricing';
import { supposeChezSoi } from '../../lib/menus/placard';
import { Segments } from './courses/Entetes';
import ToastAnnuler from './courses/ToastAnnuler';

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

/**
 * Rangée fine (40 pt) : icône, aliments déjà là en petites puces ou invitation courte, chevron. La phrase
 * complète reste dans le libellé d'accessibilité et l'explication dans la feuille ouverte au toucher.
 */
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
        <Text style={s.carteTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {t('chezVous.court', 'Ajoutez ce que vous avez déjà')}
        </Text>
      ) : (
        <View style={s.puces}>
          {montres.map((k) => (
            <View key={k} style={s.puce}>
              <Text style={s.puceTxt} numberOfLines={1}>
                {nomSur(texts, k)}
              </Text>
            </View>
          ))}
          {reste > 0 ? (
            <View style={s.puce}>
              <Text style={s.puceTxt} numberOfLines={1}>{`+${reste}`}</Text>
            </View>
          ) : null}
        </View>
      )}
      <Ionicons name="chevron-forward" size={18} color={T.muted} />
    </TouchableOpacity>
  );
});

/**
 * Garde-manger réuni (même feuille depuis Ma semaine et Découvrir) : un seul ensemble d'aliments, deux états
 * (« Cette semaine » = frigo, « Toujours » = basiques du profil, jamais achetés). Vue « Choisir » : recherche,
 * puces qui ne bougent pas (sections figées à l'ouverture : un ajout ne fait pas sauter la mise en page), choix
 * de l'état donné aux ajouts. Vue « Mon frigo et placards » : tout voir, changer d'état, retirer (Annuler 8 s).
 * Chaque geste est enregistré tout de suite. `menuKeys` : ingrédients des menus de la semaine (proposés en
 * premier). `onRecompose`, `onVoirRecettes` : facultatifs. `vueDepart` : 'choisir' (défaut) ou 'gerer'.
 */
export const DejaChezVousFeuille = memo(function DejaChezVousFeuille({
  menuKeys,
  onClose,
  onRecompose,
  onVoirRecettes,
  vueDepart,
}) {
  const t = useT();
  const { fridge, fridgeDetails, setFridge, profile, updateProfile, ingredients, texts } =
    useMenus();
  const basiquesProfil = profile && Array.isArray(profile.pantry) ? profile.pantry : [];
  // Miroir local (réponse immédiate) des deux stockages ; écrit à chaque geste.
  const [etat, setEtat] = useState(() => poserEtat(fridge, basiquesProfil, null, null));
  const etatRef = useRef(etat);
  const [change, setChange] = useState(false);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState(ETAT_SEMAINE);
  const [vue, setVue] = useState(vueDepart === 'gerer' ? 'gerer' : 'choisir');
  const [annul, setAnnul] = useState(null); // { avant, msg, at }
  // Clavier ouvert (recherche) : phrase d'aide et boutons du bas s'effacent, les résultats prennent la place.
  const clavier = useClavierOuvert();
  const ings = useMemo(
    () => (ingredients && typeof ingredients === 'object' ? ingredients : {}),
    [ingredients]
  );

  const ecrire = useCallback(
    (next, avant, details) => {
      etatRef.current = next;
      setEtat(next);
      setChange(true);
      const memes = (x, y) => x.length === y.length && x.every((k, i) => k === y[i]);
      try {
        if (!memes(next.frigo, avant.frigo)) {
          // « Annuler » : quantités et dates reviennent avec les aliments.
          const p = setFridge(
            details
              ? next.frigo.map((k) => (details[k] ? { ...details[k], key: k } : k))
              : next.frigo
          );
          if (p && p.catch) p.catch(() => {});
        }
        if (!memes(next.basiques, avant.basiques)) {
          const p = updateProfile({ pantry: next.basiques });
          if (p && p.catch) p.catch(() => {});
        }
      } catch {
        /* écriture refusée : l'état à l'écran reste, nouvel essai au prochain geste */
      }
    },
    [setFridge, updateProfile]
  );

  const poser = useCallback(
    (k, e) => {
      const avant = etatRef.current;
      ecrire(poserEtat(avant.frigo, avant.basiques, k, e), avant);
      return avant;
    },
    [ecrire]
  );

  // Puce : présent (quel que soit l'état) -> retiré ; absent -> ajouté avec l'état choisi.
  const basculer = useCallback(
    (k) => {
      const cur = etatRef.current;
      poser(k, etatAliment(cur.frigo, cur.basiques, k) ? null : mode);
    },
    [poser, mode]
  );

  const retirerAvecAnnuler = useCallback(
    (k) => {
      const details = fridgeDetails || {};
      const avant = poser(k, null);
      setAnnul({
        avant,
        details,
        msg: t('nReglages.frigo.retire', { nom: nomSur(texts, k), defaultValue: '{{nom}} retiré' }),
        at: Date.now(),
      });
    },
    [poser, t, texts, fridgeDetails]
  );

  const viderSemaine = useCallback(() => {
    const avant = etatRef.current;
    if (!avant.frigo.length) return;
    ecrire({ frigo: [], basiques: avant.basiques }, avant);
    setAnnul({
      avant,
      details: fridgeDetails || {},
      msg: t('nReglages.frigo.vide', {
        count: avant.frigo.length,
        defaultValue: '{{count}} aliments retirés',
      }),
      at: Date.now(),
    });
  }, [ecrire, t, fridgeDetails]);

  const annuler = useCallback(() => {
    const a = annul;
    setAnnul(null);
    if (a && a.avant) ecrire(a.avant, etatRef.current, a.details);
  }, [annul, ecrire]);

  // Noms normalisés calculés une fois à l'ouverture : la recherche ne relit que ce tableau.
  const index = useMemo(() => {
    const out = [];
    for (const k of Object.keys(ings)) {
      const ing = ings[k];
      if (!ing || supposeChezSoi(k, ing)) continue; // basiques du catalogue (sel, poivre) : déjà supposés là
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

  // Sections figées à l'ouverture (aucun saut de mise en page) : seuls les ajouts par la recherche s'y ajoutent.
  const [depart] = useState(() => {
    const presents = gardeManger(fridge, basiquesProfil).map((x) => x.cle);
    const sec = sectionsChezVous(presents, menuKeys, ings, { max: MAX_MENUS });
    return { presents, duMenu: sec.duMenu, frequents: sec.frequents };
  });
  const [ajouts, setAjouts] = useState([]);
  const dejaMontre = useMemo(
    () => new Set([...depart.presents, ...depart.duMenu, ...depart.frequents, ...ajouts]),
    [depart, ajouts]
  );
  const basculerRecherche = useCallback(
    (k) => {
      if (!dejaMontre.has(k)) setAjouts((a) => [...a, k]);
      basculer(k);
    },
    [dejaMontre, basculer]
  );

  const tous = useMemo(() => gardeManger(etat.frigo, etat.basiques), [etat]);
  const nTous = tous.length;

  const puce = (k, onPress) => {
    const e = etatAliment(etat.frigo, etat.basiques, k);
    return (
      <Chip
        key={k}
        small
        icon={e === ETAT_TOUJOURS ? 'infinite' : e ? 'checkmark' : 'add'}
        label={nomSur(texts, k)}
        on={!!e}
        onPress={() => (onPress || basculer)(k)}
      />
    );
  };

  const modes = [
    { value: ETAT_SEMAINE, label: t('nReglages.frigo.semaine', 'Cette semaine') },
    { value: ETAT_TOUJOURS, label: t('nReglages.frigo.toujours', 'Toujours') },
  ];

  const ligneGerer = (x) => (
    <View key={x.cle} style={s.gLigne}>
      <IngredientThumb ingKey={x.cle} />
      <Text style={s.gNom} numberOfLines={2}>
        {nomSur(texts, x.cle)}
      </Text>
      <View style={s.gEtats}>
        {modes.map((o) => {
          const on = x.etat === o.value;
          return (
            <TouchableOpacity
              key={o.value}
              onPress={() => !on && poser(x.cle, o.value)}
              style={[s.gEtat, on && s.gEtatOn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${nomSur(texts, x.cle)} : ${o.label}`}
              hitSlop={{ top: 6, bottom: 6 }}
            >
              <Text style={[s.gEtatTxt, on && s.gEtatTxtOn]} numberOfLines={1}>
                {o.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <TouchableOpacity
        onPress={() => retirerAvecAnnuler(x.cle)}
        style={s.gRetirer}
        accessibilityRole="button"
        accessibilityLabel={t('nReglages.frigo.retirer', {
          nom: nomSur(texts, x.cle),
          defaultValue: 'Retirer {{nom}}',
        })}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      >
        <Ionicons name="close" size={20} color={T.muted} />
      </TouchableOpacity>
    </View>
  );

  const semaine = tous.filter((x) => x.etat === ETAT_SEMAINE);
  const toujours = tous.filter((x) => x.etat === ETAT_TOUJOURS);

  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <View style={s.tete}>
        {vue === 'gerer' ? (
          <TouchableOpacity
            onPress={() => setVue('choisir')}
            style={[s.retour, rondNav()]}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
          </TouchableOpacity>
        ) : null}
        <TexteEquilibre style={[s.titre, { flex: 1 }]}>
          {vue === 'gerer'
            ? t('nReglages.frigo.titre', 'Mon frigo et placards')
            : t('chezVous.titre', "Ce que j'ai déjà")}
        </TexteEquilibre>
        {vue === 'choisir' ? (
          <TouchableOpacity
            onPress={() => setVue('gerer')}
            style={s.lienTout}
            accessibilityRole="button"
            hitSlop={{ top: 8, bottom: 8 }}
          >
            <Text style={s.lienToutTxt} numberOfLines={1}>
              {t('nReglages.frigo.toutVoir', {
                count: nTous,
                defaultValue: 'Tout voir ({{count}})',
              })}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {/* corps de la feuille : le bandeau « Annuler » se pose dessus, jamais sur les boutons du bas */}
      <View style={s.corps}>
        {vue === 'choisir' ? (
          <>
            <Repli replie={clavier}>
              <TexteEquilibre style={s.sous}>
                {t(
                  'chezVous.sous',
                  'Les plats qui les utilisent passent en premier, et ils ne sont pas ajoutés à vos courses.'
                )}
              </TexteEquilibre>
            </Repli>
            <View style={s.modeLigne}>
              <Text style={s.modeTxt} numberOfLines={1}>
                {t('nReglages.frigo.ajouterEn', 'Ajouter pour')}
              </Text>
              <View style={{ flex: 1 }}>
                <Segments options={modes} value={mode} onChange={setMode} />
              </View>
            </View>
            <Field
              value={q}
              onChangeText={setQ}
              placeholder={t('fridge.search')}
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
                  <View style={s.wrap}>{resultats.map((k) => puce(k, basculerRecherche))}</View>
                ) : (
                  <Text style={s.aucun}>{t('chezVous.aucun', 'Aucun aliment trouvé.')}</Text>
                )
              ) : null}
              {depart.presents.length || ajouts.length ? (
                <>
                  <Text style={s.section}>
                    {t('chezVous.chezVous', {
                      count: nTous,
                      defaultValue: 'Chez vous ({{count}})',
                    })}
                  </Text>
                  <View style={s.wrap}>
                    {depart.presents.map((k) => puce(k))}
                    {ajouts.filter((k) => !depart.presents.includes(k)).map((k) => puce(k))}
                  </View>
                </>
              ) : null}
              {depart.duMenu.length ? (
                <>
                  <Text style={s.section}>
                    {t('chezVous.duMenu', 'Dans vos menus de la semaine')}
                  </Text>
                  <View style={s.wrap}>{depart.duMenu.map((k) => puce(k))}</View>
                </>
              ) : null}
              {depart.frequents.length ? (
                <>
                  <Text style={s.section}>{t('chezVous.frequents', 'Souvent à la maison')}</Text>
                  <View style={s.wrap}>{depart.frequents.map((k) => puce(k))}</View>
                </>
              ) : null}
            </ScrollView>
          </>
        ) : nTous === 0 ? (
          // vide : message centré verticalement dans la zone, hors défilement
          <View style={s.videGerer}>
            <Ionicons name="basket-outline" size={32} color={T.muted} />
            <TexteEquilibre style={s.aucun}>
              {t(
                'nReglages.frigo.rien',
                'Rien pour l’instant. Ajoutez ce que vous avez déjà : on l’utilise en premier.'
              )}
            </TexteEquilibre>
          </View>
        ) : (
          <ScrollView
            style={s.defileGerer}
            contentContainerStyle={annul ? s.placeToast : null}
            showsVerticalScrollIndicator={false}
          >
            {toujours.length ? (
              <>
                <Text style={s.section}>
                  {t('nReglages.frigo.toujoursN', {
                    count: toujours.length,
                    defaultValue: 'Toujours chez moi ({{count}})',
                  })}
                </Text>
                <Text style={s.aide}>
                  {t('nReglages.frigo.toujoursAide', 'Jamais ajoutés aux courses (sel, huile…).')}
                </Text>
                {toujours.map(ligneGerer)}
              </>
            ) : null}
            {semaine.length ? (
              <>
                <View style={s.sectionLigne}>
                  <Text style={[s.section, { flex: 1 }]}>
                    {t('nReglages.frigo.semaineN', {
                      count: semaine.length,
                      defaultValue: 'Cette semaine ({{count}})',
                    })}
                  </Text>
                  <TouchableOpacity
                    onPress={viderSemaine}
                    accessibilityRole="button"
                    hitSlop={{ top: 8, bottom: 8 }}
                    style={s.vider}
                  >
                    <Text style={s.viderTxt} numberOfLines={1}>
                      {t('nReglages.frigo.vider', 'Tout retirer')}
                    </Text>
                  </TouchableOpacity>
                </View>
                <Text style={s.aide}>
                  {t(
                    'nReglages.frigo.semaineAide',
                    'Utilisés en premier dans vos menus, retirés des courses.'
                  )}
                </Text>
                {semaine.map(ligneGerer)}
              </>
            ) : null}
          </ScrollView>
        )}
        {annul ? (
          <ToastAnnuler
            key={annul.at}
            message={annul.msg}
            actionLabel={t('recettesPlus.undo.action', 'Annuler')}
            onAnnuler={annuler}
            onFin={() => setAnnul(null)}
            style={s.toast}
          />
        ) : null}
      </View>
      {/* frigo et placards vides : rien pour recomposer, seul « Terminé » reste */}
      <Repli replie={clavier}>
      {change && onRecompose && nTous > 0 && !onVoirRecettes ? (
        // Terminé et Recomposer côte à côte : la feuille garde sa hauteur, les puces gardent leur place
        <View style={[s.boutonsLigne, { marginTop: 12 }]}>
          <PrimaryButton
            variant="secondaire"
            label={t('chezVous.termine', 'Terminé')}
            onPress={onClose}
            style={s.boutonCourt}
          />
          <PrimaryButton
            icon="refresh"
            label={t('fix3.recomposerCourt', 'Recomposer la semaine')}
            accessibilityLabel={t('chezVous.recomposer', 'Recomposer la semaine avec ces aliments')}
            onPress={() => {
              onClose();
              onRecompose();
            }}
            style={{ flex: 1 }}
          />
        </View>
      ) : (
        <View style={{ marginTop: 12 }}>
          {onVoirRecettes && nTous > 0 ? (
            <PrimaryButton
              icon="restaurant-outline"
              label={t('nReglages.frigo.voirRecettes', 'Voir les recettes avec ces aliments')}
              onPress={() => {
                onClose();
                onVoirRecettes();
              }}
            />
          ) : (
            <PrimaryButton
              icon="checkmark"
              label={t('chezVous.termine', 'Terminé')}
              onPress={onClose}
            />
          )}
          {change && onRecompose && nTous > 0 ? (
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
      )}
      </Repli>
    </Sheet>
  );
});

/**
 * Confirmation avant l'ajout : lignes rangées par rayon (ordre du magasin), total estimé de ce qui est coché,
 * « Tout cocher / Tout décocher » ; « Déjà chez vous (m) » replié et décoché (barré).
 * onConfirm(lignes) reçoit les lignes cochées, intactes (quantités et fusion faites par sendToList).
 */
export const AAcheterFeuille = memo(function AAcheterFeuille({
  aAcheter,
  dejaLa,
  onClose,
  onConfirm,
}) {
  const t = useT();
  const { texts, lang } = useMenus();
  const achat = useMemo(() => (Array.isArray(aAcheter) ? aAcheter : []), [aAcheter]);
  const deja = useMemo(() => (Array.isArray(dejaLa) ? dejaLa : []), [dejaLa]);
  const [coches, setCoches] = useState(() => new Set(achat.map((l) => l.key)));
  const [ouvert, setOuvert] = useState(false);
  const qtyLabels = useMemo(
    () => ({
      g: t('units.g'),
      kg: t('units.kg'),
      ml: t('units.ml'),
      l: t('units.l'),
      u: t('units.u'),
    }),
    [t]
  );
  const rayons = useMemo(() => grouperParRayon(achat, (k) => nomSur(texts, k)), [achat, texts]);
  const basculer = (k) =>
    setCoches((c) => {
      const n = new Set(c);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const tout = achat.length > 0 && achat.every((l) => coches.has(l.key));
  const toutBasculer = () =>
    setCoches((c) => {
      const n = new Set(c);
      for (const l of achat) {
        if (tout) n.delete(l.key);
        else n.add(l.key);
      }
      return n;
    });
  const choisies = useMemo(() => lignesCochees(achat.concat(deja), coches), [achat, deja, coches]);
  const somme = useMemo(() => totalCoche(choisies), [choisies]);
  const ligne = (l, barre) => {
    const on = coches.has(l.key);
    let qte = '';
    try {
      const lt = lineTexts(l, t, { lang, labels: qtyLabels });
      qte = lt.qtyText || '';
    } catch {
      qte = '';
    }
    const prix =
      !l.free && Number(l.estimatedEur) > 0
        ? `${l.priceKnown ? '' : '~'}${formatEur(l.estimatedEur, lang)}`
        : '';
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
          <Text style={[s.ligneNom, barre && !on && s.barre]} numberOfLines={2}>
            {nomSur(texts, l.key)}
          </Text>
          {barre && !on ? (
            <Text style={s.ligneQte} numberOfLines={1}>
              {t('chezVous.dejaLa', 'Déjà chez vous')}
            </Text>
          ) : qte ? (
            <Text style={s.ligneQte} numberOfLines={1}>
              {qte}
            </Text>
          ) : null}
        </View>
        {prix ? (
          <Text style={[s.prix, !on && { color: T.faint }]} numberOfLines={1}>
            {prix}
          </Text>
        ) : null}
      </TouchableOpacity>
    );
  };
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <View style={s.tete}>
        <TexteEquilibre style={[s.titre, { flex: 1 }]}>
          {t('chezVous.aAcheter', { count: achat.length, defaultValue: 'À acheter ({{count}})' })}
        </TexteEquilibre>
        {achat.length ? (
          <TouchableOpacity
            onPress={toutBasculer}
            style={s.lienTout}
            accessibilityRole="button"
            hitSlop={{ top: 8, bottom: 8 }}
          >
            <Text style={s.lienToutTxt} numberOfLines={1}>
              {tout
                ? t('nReglages.courses.toutDecocher', 'Tout décocher')
                : t('nReglages.courses.toutCocher', 'Tout cocher')}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <ScrollView style={s.defileLong} showsVerticalScrollIndicator={false}>
        {achat.length ? (
          rayons.map((g) => (
            <View key={g.aisle}>
              <View style={s.rayon}>
                <Text style={s.rayonTxt} numberOfLines={1}>
                  {t(`aisles.${g.aisle}`, g.aisle)}
                </Text>
                {g.total > 0 ? <Text style={s.rayonPrix}>{formatEur(g.total, lang)}</Text> : null}
              </View>
              {g.lignes.map((l) => ligne(l, false))}
            </View>
          ))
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
      {/* ligne du total toujours là (0 € quand rien n'est coché) : la feuille ne change pas de hauteur */}
      {achat.length || deja.length ? (
        <Text style={s.total} numberOfLines={1}>
          {t('nReglages.courses.total', {
            montant: `${somme.n > 0 && somme.estime ? '~' : ''}${formatEur(somme.n > 0 ? somme.total : 0, lang)}`,
            defaultValue: 'Total estimé : {{montant}}',
          })}
        </Text>
      ) : null}
      <View style={{ marginTop: 8 }}>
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
    minHeight: 40,
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginTop: 8,
  },
  // vide : invitation courte sur une ligne (se resserre un peu plutôt que de se couper en allemand ou en russe)
  carteTxt: { flex: 1, fontSize: 14, fontWeight: '600', color: T.ink, marginHorizontal: 10 },
  puces: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    marginHorizontal: 8,
  },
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
  tete: { flexDirection: 'row', alignItems: 'center' },
  retour: { width: 36, height: 44, justifyContent: 'center' },
  lienTout: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  lienToutTxt: { fontSize: 14, fontWeight: '700', color: T.ink, textDecorationLine: 'underline' },
  modeLigne: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  modeTxt: { fontSize: 14, fontWeight: '600', color: T.ink, marginRight: 10, flexShrink: 0 },
  defileGerer: { maxHeight: 420, marginTop: 4 },
  corps: { flexShrink: 1 },
  // bandeau « Annuler » : marges des autres bandeaux, posé en bas du corps ; la liste garde de quoi défiler dessous
  toast: { left: 8, right: 8, bottom: 8 },
  placeToast: { paddingBottom: 72 },
  boutonsLigne: { flexDirection: 'row', gap: 10 },
  boutonCourt: { flexGrow: 0, flexShrink: 0, paddingHorizontal: 20 },
  videGerer: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 280,
    paddingHorizontal: 16,
  },
  aide: { fontSize: 13, color: T.muted, marginTop: 2, marginBottom: 4, lineHeight: 18 },
  sectionLigne: { flexDirection: 'row', alignItems: 'center' },
  vider: { minHeight: 44, justifyContent: 'center', paddingLeft: 12, marginTop: 10 },
  viderTxt: { fontSize: 13, fontWeight: '700', color: T.ink, textDecorationLine: 'underline' },
  gLigne: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 6 },
  gNom: { flex: 1, fontSize: 15, fontWeight: '600', color: T.ink, marginLeft: 10, marginRight: 8 },
  gEtats: {
    flexDirection: 'row',
    backgroundColor: T.subtle,
    borderRadius: RAYON.segment,
    padding: 3,
  },
  gEtat: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: RAYON.segmentInterieur,
    justifyContent: 'center',
  },
  gEtatOn: { backgroundColor: MARCHE.ink },
  gEtatTxt: { fontSize: 12, fontWeight: '700', color: T.muted },
  gEtatTxtOn: { color: MARCHE.bg },
  gRetirer: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  rayon: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  rayonTxt: { flex: 1, fontSize: 14, fontWeight: '700', color: T.ink },
  rayonPrix: { fontSize: 13, fontWeight: '600', color: T.muted, fontVariant: ['tabular-nums'] },
  prix: {
    fontSize: 14,
    fontWeight: '600',
    color: T.ink,
    marginLeft: 8,
    fontVariant: ['tabular-nums'],
  },
  total: { fontSize: 15, fontWeight: '700', color: T.ink, marginTop: 10, textAlign: 'right' },
}));
