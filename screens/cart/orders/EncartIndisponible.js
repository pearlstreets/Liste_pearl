import React from 'react';
import { Alert } from 'react-native';
import { ProductImage } from '../../../components/commun/ProductImage';
import { lireProposition, lirePropositionsOuvertes, repondreProposition } from '../../../services/actionsCommande';
import { BoutonAction, CarteAction, LigneAction, estPositif, montantCommande } from './ElementsAction';
import { relireActions, useLectureReferences } from './useLectureReferences';

const nombre = (v) => Number(v) || 1;
// « 2 × Pain ». « 1 × » seulement si l'article commandé en avait plusieurs.
const avecQuantite = (quantite, texte, commandee) => {
  const n = nombre(quantite || commandee);
  return n > 1 || nombre(commandee) > 1 ? `${n} × ${texte}` : texte;
};
const memePrix = (c, article) => Math.round(Number(c.prix) * 100) * nombre(c.quantite || article.quantite)
  === Math.round(Number(article.prix_unitaire) * 100) * nombre(article.quantite);

/** Ce que la réponse a donné. Un remboursement n'est dit fait que si le serveur le confirme. */
export function texteReponse(p, t) {
  const article = p.article || {};
  const lignes = [];
  if (p.statut === 'choisie') {
    const c = (Array.isArray(p.choix) ? p.choix : []).find((x) => x && x.cle === p.choisi) || {};
    lignes.push(t('commandeActions.choixNote', { boutique: p.boutique?.nom || '', produit: avecQuantite(c.quantite, c.titre || '', article.quantite) }));
  } else if (p.statut === 'remboursee') {
    lignes.push(t('commandeActions.retireFait', { article: article.titre || '' }));
  } else {
    return t('commandeActions.plusEnAttente');
  }
  const r = p.remboursement;
  const cle = { fait: 'remboursementFait', en_cours: 'remboursementEnCours' }[r && r.etat];
  if (cle && estPositif(r.montant)) lignes.push(t('commandeActions.' + cle, { montant: montantCommande(r.montant, p.devise) }));
  return lignes.join('\n');
}

export function PropositionIndisponible({ proposition: p, t, apresAction }) {
  const [coche, setCoche] = React.useState(null); // null, { cle } ou { rembourser: true }
  const [envoi, setEnvoi] = React.useState(false);
  const [finie, setFinie] = React.useState(false);
  // Verrou immédiat, de la demande de confirmation à la fin de l'envoi : un double appui n'envoie qu'une réponse.
  const verrou = React.useRef(false);
  const article = p.article || {};
  const choix = (Array.isArray(p.choix) ? p.choix : []).filter((c) => c && c.cle != null);
  const voulu = coche && coche.cle != null ? choix.find((c) => c.cle === coche.cle && c.stock_ok !== false) : null;
  const rembourser = !!(coche && coche.rembourser);
  const argent = (v) => montantCommande(v, p.devise);

  const envoyer = async (corps) => {
    setEnvoi(true);
    const r = await repondreProposition(p.id, corps);
    let fin = r.ok && r.data.statut !== 'ouverte' ? r.data : null;
    if (!fin) {
      // Réponse perdue ou déjà répondu : l'état réel est relu avant de parler d'échec.
      const relue = await lireProposition(p.id);
      const close = !!relue && !!relue.statut && relue.statut !== 'ouverte';
      if (!r.code && relue && ['choisie', 'remboursee'].includes(relue.statut)) fin = relue;
      else if (close && !r.code) Alert.alert(t('commandeActions.choixImpossible'), t('commandeActions.plusEnAttente'));
      else Alert.alert(t('commandeActions.choixImpossible'), r.message || t('commandeActions.nonConfirme'));
      if (close) setFinie(true);
      if (r.code) setCoche(null);
    }
    if (fin) {
      setFinie(true);
      Alert.alert(t('commandeActions.choixEnregistre'), texteReponse(fin, t));
    }
    verrou.current = false;
    setEnvoi(false);
    relireActions();
    if (apresAction) apresAction();
  };

  const confirmer = () => {
    if (verrou.current || (!voulu && !rembourser)) return;
    verrou.current = true;
    const nom = article.titre || '';
    const phrases = voulu
      ? [t('commandeActions.confirmerRemplacement', { article: nom, produit: avecQuantite(voulu.quantite, voulu.titre, article.quantite) }),
        estPositif(voulu.rendu) ? t('commandeActions.rembourses', { montant: argent(voulu.rendu) }) : '']
      : [t('commandeActions.confirmerRemboursement', { article: nom, montant: argent(article.montant_rembourse_si_refus) }),
        p.autres_articles ? '' : t('commandeActions.dernier')];
    Alert.alert(t('commandeActions.confirmerTitre'), phrases.filter(Boolean).join('\n'), [
      { text: t('common.cancel'), style: 'cancel', onPress: () => { verrou.current = false; } },
      { text: t('commandeActions.confirmerChoix'), onPress: () => envoyer(voulu ? { action: 'choisir', cle: voulu.cle } : { action: 'rembourser' }) },
    ], { cancelable: false });
  };

  if (finie) return null;
  const prixPaye = avecQuantite(article.quantite, argent(article.prix_unitaire));
  return (
    <CarteAction titre={t('commandeActions.indispoTitre')} reference={p.boutique?.nom || ''}
      message={[p.message || t('commandeActions.indispoMessage', { article: article.titre || '' }),
        t('commandeActions.aLaPlace', { article: article.titre || '', prix: prixPaye }),
        p.autres_articles ? t('commandeActions.reste') : ''].filter(Boolean).join('\n')}>
      {choix.map((c) => {
        const epuise = c.stock_ok === false;
        const suite = estPositif(c.rendu) ? t('commandeActions.rembourses', { montant: argent(c.rendu) })
          : memePrix(c, article) ? t('commandeActions.memePrix') : '';
        return (
          <LigneAction key={String(c.cle)} titre={c.titre} choisie={voulu === c} inactive={envoi || epuise}
            vignette={<ProductImage uri={c.image} name={c.titre} size={44} />}
            detail={[avecQuantite(c.quantite, argent(c.prix), article.quantite), suite].filter(Boolean).join(' · ')}
            note={epuise ? t('commandeActions.epuise') : ''} onPress={() => setCoche({ cle: c.cle })} />
        );
      })}
      <LigneAction titre={t('commandeActions.prefereRembourse')} choisie={rembourser} inactive={envoi}
        detail={[argent(article.montant_rembourse_si_refus), t('commandeActions.surMoyen')].filter(Boolean).join(' · ')}
        onPress={() => setCoche({ rembourser: true })} />
      <BoutonAction libelle={t('commandeActions.confirmerChoix')} occupe={envoi} inactif={!voulu && !rembourser} onPress={confirmer} />
    </CarteAction>
  );
}

/** Articles indisponibles de la commande, toutes boutiques comprises. Rien sans proposition ouverte. */
export default function EncartIndisponible({ order, statuts, t, apresAction }) {
  const lus = useLectureReferences(order, statuts, lirePropositionsOuvertes);
  return lus.flatMap(({ donnees }) => donnees).map((p) => (
    <PropositionIndisponible key={String(p.id)} proposition={p} t={t} apresAction={apresAction} />
  ));
}
