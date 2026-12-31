// Carte d'une boutique, partagée par Boutiques et Comparer : vignette, nom,
// adresse, cœur favori, nombre de produits, modes de réception, minimum de
// commande et frais. Une donnée inconnue n'est jamais affichée (pas de
// « 0 € », pas de mode supposé).
// Infos réelles (minimum, modes) : /users/company/<id>/details, lues au plus
// 4 à la fois, gardées 5 minutes et sur le téléphone (lib/modesBoutiques, useInfosCartesBoutiques).
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import ImageCache from '../../components/ui/ImageCache';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { RAYON, TAILLES } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import { creerStyles } from '../../components/ui/apparence';
import { Squelette, BlocSquelette } from '../../components/ui/Squelette';
import { hydraterModes, infosConnues, infosDeLaListe, connueParListe, surInfosListe, rangerFile, lireInfosBoutiqueMemo } from '../../lib/modesBoutiques';
import { villePaysDrapeau } from '../../lib/adresse';

/**
 * { [id]: infos } des boutiques demandées, lues quand `actif` (segment visible). Infos déjà connues (mémoire
 * ou téléphone) rendues tout de suite. Absent = lecture en cours ; null = lecture ratée (plus de squelette).
 * Chaque id n'est lu qu'une fois par montage, dans l'ordre demandé le plus récent (les premières cartes d'abord) ;
 * pas du tout si la liste des horaires donne déjà ses modes. Aucune mise à jour après démontage.
 */
export function useInfosCartesBoutiques(ids, actif = true) {
  const cle = (Array.isArray(ids) ? ids : []).filter((id) => id != null && id !== '').map(String).join(',');
  const [lues, setInfos] = React.useState({});
  const demandes = React.useRef(new Set());
  const file = React.useRef([]);
  const lecteurs = React.useRef(0);
  const [recu, setRecu] = React.useState(0);
  React.useEffect(() => surInfosListe(() => setRecu((n) => n + 1)), []);
  // Monté : une lecture lancée par un rendu précédent arrive quand même (la
  // liste des ids grandit au défilement), jamais après le démontage.
  const monte = React.useRef(true);
  React.useEffect(() => { monte.current = true; return () => { monte.current = false; }; }, []);
  React.useEffect(() => {
    if (!actif || !cle) return;
    const ordre = cle.split(',');
    const aLire = ordre.filter((id) => !demandes.current.has(id) && !connueParListe(id));
    aLire.forEach((id) => demandes.current.add(id));
    file.current = rangerFile(file.current, aLire, ordre);
    if (!aLire.length) return;
    hydraterModes().then(() => {
      if (!monte.current) return;
      const connues = infosConnues(aLire);
      if (Object.keys(connues).length) setInfos((prev) => ({ ...connues, ...prev }));
      // 4 lecteurs au plus, chacun prend la tête de la file au moment où il est libre.
      const lire = async () => {
        lecteurs.current += 1;
        while (file.current.length) {
          const id = file.current.shift();
          // Modes arrivés entre-temps avec la liste des horaires : fiche inutile.
          if (connueParListe(id)) { demandes.current.delete(id); continue; }
          let info = null;
          try { info = await lireInfosBoutiqueMemo(id); } catch { info = null; }
          // Lecture ratée : l'id pourra être redemandé plus tard, les infos déjà connues restent.
          if (!info) demandes.current.delete(id);
          if (monte.current) setInfos((prev) => (prev[id] === info || (!info && prev[id]) ? prev : { ...prev, [id]: info }));
        }
        lecteurs.current -= 1;
      };
      for (let n = Math.min(4 - lecteurs.current, file.current.length); n > 0; n -= 1) lire();
    });
  }, [actif, cle, recu]);
  return React.useMemo(() => {
    const demandees = cle ? cle.split(',') : [];
    return { ...infosConnues(demandees), ...lues, ...infosDeLaListe(demandees) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, lues, recu]);
}

/**
 * nom, image, adresse : la boutique. nbProduits : badge (masqué si null).
 * favori, onFavori : cœur (masqué sans onFavori). onPress : carte touchable.
 * gauche : élément posé avant la vignette (case à cocher de Comparer).
 * infos : réponse de lireInfosBoutique (modes, minimum), null = inconnues.
 * modesEnAttente : modes pas encore lus, leurs pastilles sont en squelette (carte compacte).
 * montrerModes / montrerMinimum : afficher ces infos quand elles sont connues.
 * ligneFrais : texte de frais (Comparer, livraison), masqué si vide.
 * enCarte : fond de carte (Boutiques) ; false = en-tête posé dans une carte.
 * taille : côté de la vignette.
 * sousNom : ligne posée sous le nom, au-dessus de l'adresse (horaire de Boutiques).
 * apresAdresse : texte court au bout de la ligne d'adresse (« · 1,7 km » dans Boutiques).
 * compacte : carte resserrée de Boutiques (vignette en haut, pastilles sous l'image sur une seule ligne, cœur 32 et flèche
 * dessous dans une colonne de droite).
 */
export default function CarteBoutique({
  nom, image, adresse, nbProduits = null, favori = false, onFavori, onPress, gauche = null,
  infos = null, montrerModes = true, montrerMinimum = true, ligneFrais = '', enCarte = true,
  taille = 64, chevron = false, fmtPrice, style, sousNom = null, compacte = false, apresAdresse = '', modesEnAttente = false,
}) {
  const { t, i18n } = useTranslation();
  const { texte: ligneAdresse, drapeau } = adresse ? villePaysDrapeau(adresse, i18n?.language) : { texte: '', drapeau: '' };
  const modes = [];
  if (montrerModes && infos) {
    if (infos.retraitPossible === true) modes.push({ cle: 'collect', icone: 'bag-handle-outline', libelle: t('productsScreen.clickAndCollect') });
    if (infos.livraisonPossible === true) modes.push({ cle: 'delivery', icone: 'bicycle-outline', libelle: t('productsScreen.delivery') });
  }
  const minimum = montrerMinimum && infos && Number(infos.minimum) > 0 && typeof fmtPrice === 'function'
    ? t('commande.minimumCourt', { montant: fmtPrice(infos.minimum) }) : '';
  const vignette = { width: taille, height: taille, borderRadius: taille >= 56 ? 12 : 10 };

  const corps = (
    <>
      {gauche ? <View style={st.gauche}>{gauche}</View> : null}
      <View style={[st.vignette, vignette, compacte && st.vignetteCompacte]}>
        {image ? (
          <ImageCache source={{ uri: image }} style={st.image} resizeMode="cover" />
        ) : (
          <Ionicons name="storefront" size={Math.round(taille * 0.46)} color={THEME.brand} />
        )}
      </View>
      <View style={[st.texte, compacte && { height: taille }, compacte && st.texteCompacte]}>
        <Text style={[st.nom, compacte && st.nomCompacte]} numberOfLines={1}>{nom || t('productsScreen.defaultShop')}</Text>
        {sousNom}
        {ligneAdresse ? (
          <View style={st.ligneAdresse}>
            <Text style={[st.adresse, compacte && st.adresseCompacte, st.adresseTexte]} numberOfLines={1}>{ligneAdresse}</Text>
            {drapeau ? <Text style={[st.adresse, compacte && st.adresseCompacte]}>{' '}{drapeau}</Text> : null}
            {apresAdresse ? <Text style={[st.adresse, compacte && st.adresseCompacte, st.apresAdresse]} numberOfLines={1}>{' · '}{apresAdresse}</Text> : null}
          </View>
        ) : null}
        {compacte ? null : (
        <View style={st.meta}>
          {nbProduits != null ? (
            <View style={st.badge}><Text style={st.badgeTxt} numberOfLines={1}>{t('counts.products', { count: Number(nbProduits) || 0 })}</Text></View>
          ) : null}
          {modes.map((m) => (
            <View key={m.cle} style={[st.puce, COULEURS_MODES[m.cle].fond]}>
              <Ionicons name={m.icone} size={12} color={COULEURS_MODES[m.cle].encre} />
              <Text style={[st.puceTxt, COULEURS_MODES[m.cle].texte]} numberOfLines={1}>{m.libelle}</Text>
            </View>
          ))}
          {minimum ? <View style={st.puce}><Text style={[st.puceTxt, st.sansIcone]} numberOfLines={1}>{minimum}</Text></View> : null}
        </View>
        )}
        {ligneFrais ? (
          <View style={st.frais}>
            <Ionicons name="bicycle-outline" size={14} color={THEME.muted} />
            <Text style={st.fraisTxt} numberOfLines={2}>{ligneFrais}</Text>
          </View>
        ) : null}
      </View>
      {chevron && onPress && !compacte ? <Ionicons name="chevron-forward" size={18} color={THEME.faint} style={st.chevron} /> : null}
    </>
  );

  const coeur = onFavori ? (
    <TouchableOpacity activeOpacity={0.8} onPress={onFavori}
      style={[st.coeur, compacte && st.coeurPetit, favori && st.coeurOn]}
      accessibilityRole="button" accessibilityState={{ selected: !!favori }} accessibilityLabel={`${t('tabs.favorites')} ${nom || ''}`}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
      <Ionicons name={favori ? 'heart' : 'heart-outline'} size={compacte ? 16 : 17} color={favori ? THEME.terra : THEME.muted} />
    </TouchableOpacity>
  ) : null;

  const haut = (
    <>
      {onPress ? (
        <TouchableOpacity activeOpacity={0.9} style={[st.zone, compacte && st.zoneHaut]} onPress={onPress} accessibilityRole="button" accessibilityLabel={nom}>
          {corps}
        </TouchableOpacity>
      ) : (
        <View style={[st.zone, compacte && st.zoneHaut]}>{corps}</View>
      )}
      {/* Cœur : frère de la zone touchable (jamais un touchable dans un autre, iOS). */}
      {onFavori && !compacte ? coeur : null}
      {/* Carte compacte : colonne de droite, cœur en haut et flèche juste dessous, sur le même axe. */}
      {compacte && (onFavori || (chevron && onPress)) ? (
        <View style={st.colonneDroite}>
          {onFavori ? coeur : null}
          {chevron && onPress ? (
            <TouchableOpacity activeOpacity={0.8} onPress={onPress} style={st.chevronBas} accessibilityRole="button" accessibilityLabel={nom}
              hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}>
              <Ionicons name="chevron-forward" size={18} color={THEME.faint} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </>
  );

  if (!compacte) return <View style={[enCarte ? st.carte : st.entete, style]}>{haut}</View>;
  // Carte compacte : pastilles SOUS l'image, sur toute la largeur, alignées sur le bord gauche de l'image.
  const pastilles = <PastillesUneLigne nbProduits={nbProduits} modes={modes} minimum={minimum} enAttente={modesEnAttente && !infos} t={t} />;
  return (
    <View style={[enCarte ? st.carte : st.entete, st.carteColonne, style]}>
      <View style={st.haut}>{haut}</View>
      {onPress ? (
        <TouchableOpacity activeOpacity={0.9} onPress={onPress} accessible={false}>{pastilles}</TouchableOpacity>
      ) : pastilles}
    </View>
  );
}

// Carte compacte (Boutiques, demande du 14/12) : pastilles sous l'image, toujours sur UNE ligne, jamais
// coupées ; si elles ne tiennent pas (écran étroit), la pastille de service la plus à droite passe en
// icône seule, puis l'autre si besoin. Les largeurs « avec texte » sont gardées
// pour décider sans aller-retour.
const ECART_PASTILLES = 6;
const LARGEUR_ICONE_SEULE = 8 + 12 + 8;
function PastillesUneLigne({ nbProduits, modes, minimum, enAttente, t }) {
  const [iconesSeules, setIconesSeules] = React.useState(0); // nb de pastilles de service en icône seule (depuis la droite)
  const largeurs = React.useRef({});
  const largeurLigne = React.useRef(0);
  const cles = [];
  if (nbProduits != null) cles.push('produits');
  modes.forEach((m) => cles.push(m.cle));
  if (minimum) cles.push('minimum');
  const signature = cles.join(',');
  const decider = React.useCallback(() => {
    const dispo = largeurLigne.current;
    if (!dispo || cles.some((c) => largeurs.current[c] == null)) return;
    const services = modes.map((m) => m.cle);
    const besoin = (n) => cles.reduce((tot, c) => {
      const rang = services.indexOf(c);
      const icone = rang >= 0 && rang >= services.length - n;
      return tot + (icone ? LARGEUR_ICONE_SEULE : largeurs.current[c]);
    }, 0) + ECART_PASTILLES * (cles.length - 1);
    let n = 0;
    while (n < services.length && besoin(n) > dispo + 0.5) n += 1;
    setIconesSeules((prev) => (prev === n ? prev : n));
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps
  const mesurer = (cle, avecTexte) => (e) => {
    if (!avecTexte) return;
    const w = e.nativeEvent.layout.width;
    if (largeurs.current[cle] === w) return;
    largeurs.current[cle] = w;
    decider();
  };
  return (
    <View style={[st.meta, st.metaUneLigne, st.metaSousImage]} onLayout={(e) => { largeurLigne.current = e.nativeEvent.layout.width; decider(); }}>
      {nbProduits != null ? (
        <View style={[st.badge, st.pastilleCompacte]} onLayout={mesurer('produits', true)}>
          <Text style={st.badgeTxt} numberOfLines={1}>{t('counts.products', { count: Number(nbProduits) || 0 })}</Text>
        </View>
      ) : null}
      {enAttente ? (
        <Squelette style={st.attente}>
          <BlocSquelette style={[st.pastilleAttente, { width: 112 }]} />
          <BlocSquelette style={[st.pastilleAttente, { width: 84 }]} />
        </Squelette>
      ) : null}
      {modes.map((m, i) => {
        const iconeSeule = i >= modes.length - iconesSeules;
        return (
          <View key={m.cle} style={[st.puce, st.pastilleCompacte, COULEURS_MODES[m.cle].fond]} onLayout={mesurer(m.cle, !iconeSeule)}
            accessible accessibilityLabel={m.libelle}>
            <Ionicons name={m.icone} size={12} color={COULEURS_MODES[m.cle].encre} />
            {iconeSeule ? null : <Text style={[st.puceTxt, COULEURS_MODES[m.cle].texte]} numberOfLines={1}>{m.libelle}</Text>}
          </View>
        );
      })}
      {minimum ? (
        <View style={[st.puce, st.pastilleCompacte]} onLayout={mesurer('minimum', true)}>
          <Text style={[st.puceTxt, st.sansIcone]} numberOfLines={1}>{minimum}</Text>
        </View>
      ) : null}
    </View>
  );
}

// Pastilles des modes de réception (palette des apps Pearl, demande du 14/12) : Livraison en orange
// Pearl Delivery assombri, Click & Collect en vert Pearl. Même forme que les autres pastilles.
const LIVRAISON = '#E85D0C';
const COLLECT = '#00876E';
const COULEURS_MODES = {
  delivery: { fond: { backgroundColor: '#FFF0E6' }, encre: LIVRAISON, texte: { color: LIVRAISON } },
  collect: { fond: { backgroundColor: '#E6F6F2' }, encre: COLLECT, texte: { color: COLLECT } },
};

const st = creerStyles(() => ({
  carte: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  entete: { flexDirection: 'row', alignItems: 'center' },
  zone: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  gauche: { marginRight: 12, flexShrink: 0 },
  vignette: { flexShrink: 0, overflow: 'hidden', backgroundColor: THEME.brandSoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  image: { width: '100%', height: '100%' },
  texte: { flex: 1, minWidth: 0 },
  nom: { fontSize: 16, fontWeight: '600', color: THEME.ink },
  ligneAdresse: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  adresseTexte: { flexShrink: 1 },
  // Distance au bout de la ligne d'adresse (Boutiques), jamais coupée.
  apresAdresse: { flexShrink: 0, fontVariant: ['tabular-nums'] },
  adresse: { fontSize: 13, color: THEME.muted, marginTop: 2, fontWeight: '400' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 6 },
  badge: { flexShrink: 1, backgroundColor: THEME.terraSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, marginRight: 6, marginTop: 2 },
  badgeTxt: { color: THEME.terraDark, fontSize: 12, fontWeight: '600' },
  puce: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.subtle, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, marginRight: 6, marginTop: 2, flexShrink: 1 },
  puceTxt: { fontSize: 12, color: THEME.muted, marginLeft: 4, fontWeight: '600', flexShrink: 1 },
  sansIcone: { marginLeft: 0 },
  frais: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  fraisTxt: { fontSize: 13, color: THEME.muted, fontWeight: '600', marginLeft: 4, flexShrink: 1 },
  chevron: { marginLeft: 8 },
  coeur: { width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, marginLeft: 12, alignSelf: 'flex-start' },
  // Carte compacte (Boutiques) : vignette alignée en haut, pastilles plus basses, cœur de 36.
  zoneHaut: { alignItems: 'center' },
  // Carte compacte : même espace à droite de l'image qu'à sa gauche (bord de la carte), user 15/12.
  vignetteCompacte: { marginRight: 16 },
  // Carte compacte, comme les grosses applis (user 15/12) : texte centré sur la hauteur de l'image,
  // même écart serré (3) entre nom, horaire et ville, horaire et ville même taille.
  texteCompacte: { justifyContent: 'center' },
  nomCompacte: { fontSize: 17 },
  adresseCompacte: { fontSize: 14, fontWeight: '500', marginTop: 3 },
  // Carte compacte (14/12) : haut (image, textes, cœur et flèche) puis pastilles sous l'image, sur une
  // seule ligne, taille d'origine, jamais rétrécies ni coupées.
  carteColonne: { flexDirection: 'column', alignItems: 'stretch' },
  haut: { flexDirection: 'row', alignItems: 'flex-start' },
  metaUneLigne: { flexWrap: 'nowrap', overflow: 'hidden' },
  metaSousImage: { marginTop: 8 },
  pastilleCompacte: { paddingVertical: 2, marginRight: ECART_PASTILLES, flexShrink: 0 },
  // Même hauteur que les vraies pastilles : la carte ne bouge pas quand elles arrivent.
  attente: { flexDirection: 'row', flexShrink: 1, marginTop: 2 },
  pastilleAttente: { height: 19, borderRadius: 999, marginRight: ECART_PASTILLES, flexShrink: 1 },
  coeurPetit: { width: 32, height: 32, borderRadius: 16, marginLeft: 0, alignSelf: 'center' },
  colonneDroite: { alignSelf: 'center', alignItems: 'center', marginLeft: 8, flexShrink: 0 },
  chevronBas: { marginTop: 6 },
  coeurOn: { borderColor: THEME.terra, backgroundColor: THEME.terraSoft },
}));

