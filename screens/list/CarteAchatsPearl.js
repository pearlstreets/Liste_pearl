// Carte « Coché après votre achat sur Pearl Streets » en tête de Ma Liste, avec « Annuler » (lib/achatsPearlStreets.js).
// Lecture lancée après le premier affichage, au retour sur l'écran et dans l'app. Rien d'affiché tant que rien n'est coché.
import React from 'react';
import { AppState, DeviceEventEmitter, InteractionManager, Text, TouchableOpacity, View } from 'react-native';
import { THEME } from '../../components/commun/theme';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { annulerCochesAchats, cocherAchatsPearl, lireCochesAchats, oublierCochesAchats } from '../../lib/achatsPearlStreets';
import { nomAffiche } from '../../lib/nomArticle';

const PREMIERE_LECTURE_MS = 2000;
const RELECTURE_MS = 60 * 1000;
const NOMS_MONTRES = 4;

/**
 * `actif` : Ma Liste à l'écran et compte connecté (ni visiteur, ni liste reçue).
 * `vider` : écrit tout de suite la saisie en attente, pour ne jamais l'écraser.
 */
export default function CarteAchatsPearl({ t, langue, actif, vider }) {
  const [coches, setCoches] = React.useState([]);
  const enCours = React.useRef(false);
  const props = React.useRef({});
  props.current = { langue, vider };

  React.useEffect(() => {
    if (!actif) return undefined;
    let vivant = true;
    let minuteur = null;
    const relire = () => lireCochesAchats().then((c) => {
      if (vivant) setCoches((avant) => (JSON.stringify(avant) === JSON.stringify(c) ? avant : c));
    });
    const passer = (force) => cocherAchatsPearl({ langue: props.current.langue, avantEcriture: props.current.vider, force }).then((r) => {
      // Commande à peine passée : une seule relecture, une minute plus tard.
      if (vivant && !force && r && r.bientot) minuteur = setTimeout(() => passer(true), RELECTURE_MS);
      if (vivant && r && r.nouvelles) relire();
    });
    const tache = InteractionManager.runAfterInteractions(() => {
      if (!vivant) return;
      relire();
      minuteur = setTimeout(() => passer(false), PREMIERE_LECTURE_MS);
    });
    const subs = [
      AppState.addEventListener('change', (etat) => { if (etat === 'active') passer(false); }),
      // Déconnexion ou autre compte : rien du précédent ne reste affiché.
      DeviceEventEmitter.addListener('USER_DATA_CLEARED', () => setCoches([])),
      DeviceEventEmitter.addListener('COMPTE_CHANGE', relire),
    ];
    return () => {
      vivant = false;
      if (tache && tache.cancel) tache.cancel();
      clearTimeout(minuteur);
      subs.forEach((s) => s && s.remove && s.remove());
    };
  }, [actif]);

  if (!actif || !coches.length) return null;
  // Styles chargés à l'affichage seulement : la carte est rare.
  const { cartStyles } = require('../cart/cartStyles');
  const noms = [...new Set(coches.map((c) => nomAffiche(c.article, langue)).filter(Boolean))];
  const reste = noms.length - NOMS_MONTRES;
  const finir = (action) => {
    if (enCours.current) return;
    enCours.current = true;
    action().then(lireCochesAchats).then(setCoches).finally(() => { enCours.current = false; });
  };
  const bouton = [cartStyles.prevenirBtn, { flex: 1, marginTop: 0, backgroundColor: THEME.card }];
  const texteBouton = [cartStyles.prevenirBtnTxt, { marginStart: 0 }];
  return (
    <View style={cartStyles.prevenirCarte}>
      <TexteEquilibre style={cartStyles.prevenirTxt}>
        {t('listScreen.achatPearlCoche', {
          noms: noms.slice(0, NOMS_MONTRES).join(', ') + (reste > 0 ? ` +${reste}` : ''),
          defaultValue: 'Coché après votre achat sur Pearl Streets : {{noms}}',
        })}
      </TexteEquilibre>
      <View style={{ flexDirection: 'row', marginTop: 12 }}>
        <TouchableOpacity onPress={() => finir(() => annulerCochesAchats(vider))} activeOpacity={0.85} style={[bouton, { marginEnd: 8 }]} accessibilityRole="button">
          <Text style={texteBouton} numberOfLines={1}>{t('listScreen.cancel', 'Annuler')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => finir(oublierCochesAchats)} activeOpacity={0.85} style={bouton} accessibilityRole="button">
          <Text style={texteBouton} numberOfLines={1}>{t('common.close', 'Fermer')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
