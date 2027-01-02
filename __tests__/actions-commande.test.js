// Article indisponible, livraison à reprogrammer, code de retrait : plusieurs références, hors connexion,
// confirmation avant l'envoi, jamais deux envois, état relu après un délai dépassé.
import { Alert } from 'react-native';
import fr from '../locales/fr.json';
import { apiGet, apiJsonWithStatus, getTokens } from '../services/api';
import { getDetailCommandeServeur } from '../services/orders';
import {
  referencesCommande, lireCodeRetrait, lirePropositionsOuvertes, lireReprogrammation, repondreProposition,
} from '../services/actionsCommande';
import { PropositionIndisponible, default as EncartIndisponible } from '../screens/cart/orders/EncartIndisponible';
import { LivraisonAReprogrammer, default as EncartReprogrammation } from '../screens/cart/orders/EncartReprogrammation';
import CodeRetrait from '../screens/cart/orders/CodeRetrait';

// React réduit à un seul composant : états et effets gardés d'un rendu à l'autre.
const mockR = { cases: [], i: 0, effets: [] };
jest.mock('react', () => {
  const vrai = jest.requireActual('react');
  const une = (init) => {
    const k = mockR.i++;
    if (!(k in mockR.cases)) mockR.cases[k] = init();
    return k;
  };
  const faux = {
    ...vrai,
    useRef: (v) => mockR.cases[une(() => ({ current: v }))],
    useState: (v) => {
      const k = une(() => v);
      return [mockR.cases[k], (x) => { mockR.cases[k] = typeof x === 'function' ? x(mockR.cases[k]) : x; }];
    },
    useEffect: (f, deps) => {
      const c = mockR.cases[une(() => ({}))];
      if (c.deps && c.deps.every((d, i) => d === deps[i])) return;
      c.deps = deps;
      mockR.effets.push(() => { if (c.fin) c.fin(); c.fin = f(); });
    },
  };
  return { ...faux, __esModule: true, default: faux };
});
const mockApp = { ecouteurs: [] };
jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() }, View: 'View', Text: 'Text', TouchableOpacity: 'TouchableOpacity', ScrollView: 'ScrollView',
  ActivityIndicator: 'ActivityIndicator',
  AppState: { addEventListener: (_, f) => { mockApp.ecouteurs.push(f); return { remove: () => {} }; } },
}));
jest.mock('../services/api', () => ({ apiGet: jest.fn(), apiJsonWithStatus: jest.fn(), getTokens: jest.fn() }));
jest.mock('../services/orders', () => ({ getDetailCommandeServeur: jest.fn() }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, TAILLES: {}, RAYON: {}, TYPO: {} }));
jest.mock('../components/commun/theme', () => ({ THEME: {} }));
jest.mock('../components/commun/ProductImage', () => ({ ProductImage: 'ProductImage' }));
jest.mock('../components/ui/TexteEquilibre', () => ({ __esModule: true, default: 'Text' }));
jest.mock('../screens/profile/profStyles', () => ({ profStyles: {} }));
jest.mock('../i18n', () => ({ __esModule: true, default: { language: 'fr' } }));

const t = (cle, v = {}) => {
  const s = cle.split('.').reduce((o, k) => (o ? o[k] : undefined), fr);
  if (typeof s !== 'string') throw new Error('clé absente : ' + cle);
  return s.replace(/\{\{(\w+)\}\}/g, (_, k) => v[k]);
};
const A = (k, v) => t('commandeActions.' + k, v);
const attendre = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

// Rend le composant, joue ses effets ; développe les sous-composants sans état.
const rendre = (C, props) => {
  mockR.i = 0;
  const arbre = C(props);
  mockR.effets.splice(0).forEach((f) => f());
  return arbre;
};
const noeuds = (n, acc = []) => {
  if (Array.isArray(n)) n.forEach((x) => noeuds(x, acc));
  else if (n && typeof n === 'object') {
    acc.push(n);
    if (typeof n.type === 'function') noeuds(n.type(n.props), acc);
    else noeuds(n.props.children, acc);
  } else if (n != null && typeof n !== 'boolean') acc.push(String(n));
  return acc;
};
const textes = (arbre) => noeuds(arbre).filter((x) => typeof x === 'string').join('\n');
const bouton = (arbre, libelle) => noeuds(arbre).find((x) => x.type === 'TouchableOpacity' && x.props.accessibilityLabel === libelle);
const alerte = (i = -1) => Alert.alert.mock.calls.at(i);
const appuyer = (libelle) => alerte()[2].find((b) => b.text === libelle).onPress();

const proposition = (plus) => ({
  id: 9, statut: 'ouverte', message: '', boutique: { nom: 'Fournil' }, devise: 'EUR', autres_articles: true, remboursement: null,
  article: { titre: 'Brioche', quantite: 1, prix_unitaire: '6.00', montant_rembourse_si_refus: '6.00' },
  choix: [
    { cle: 'a', titre: 'Pain au lait', prix: '5.00', quantite: 1, rendu: '1.00', stock_ok: true },
    { cle: 'b', titre: 'Cake', prix: '6.00', quantite: 1, rendu: '0.00', stock_ok: false },
  ],
  ...plus,
});
const reprog = (plus) => ({
  order_id: 'R1', etat: 'ouverte', expire_at: 'x', message: 'Aucun livreur.', devise: 'EUR', choix: null,
  options: [
    { choix: 'annuler', libelle: 'Annuler et être remboursé', a_rembourser: '20.00' },
    { choix: 'autre_horaire', libelle: 'Autre horaire', frais: '4.00', jours: [
      { date: '2027-01-04', creneaux: [{ start: 's1', end: 'e1', libelle: '10:00 - 12:00' }] },
      { date: '2027-01-05', creneaux: [{ start: 's2', end: 'e2', libelle: '14:00 - 16:00' }] }] },
    { choix: 'click_collect', libelle: 'Retrait', frais: '0.00', a_rembourser: '4.00', adresse_retrait: '1 rue A' },
  ],
  ...plus,
});
const http = (status, data) => ({ ok: status < 300, status, data });
const order = (ids) => ({ id: 1, mode: 'collect', marketplaceOrderIds: ids });

beforeEach(() => {
  mockR.cases.forEach((c) => { if (c && c.fin) c.fin(); }); // composant du test précédent démonté
  mockR.cases = []; mockR.effets = []; mockApp.ecouteurs = [];
  [Alert.alert, apiGet, apiJsonWithStatus, getTokens, getDetailCommandeServeur].forEach((f) => f.mockReset());
  getTokens.mockResolvedValue({ access: 'x' });
});

describe('service', () => {
  test('références : textes, sans vide ni doublon', () => {
    expect(referencesCommande(order(['A', 12, null, '', 'A', '12']))).toEqual(['A', '12']);
    expect(referencesCommande({})).toEqual([]);
    expect(referencesCommande(null)).toEqual([]);
  });

  test('sans compte : aucun appel ; hors connexion ou panne : inconnu ; 404 : rien', async () => {
    getTokens.mockResolvedValueOnce(null);
    expect(await lireReprogrammation('A')).toBeNull();
    expect(apiGet).not.toHaveBeenCalled();
    apiGet.mockRejectedValueOnce(new Error('réseau'));
    expect(await lireReprogrammation('A')).toBeUndefined();
    apiGet.mockResolvedValueOnce({ statusCode: 500, status: false });
    expect(await lireReprogrammation('A')).toBeUndefined();
    apiGet.mockResolvedValueOnce({ detail: 'Trop de demandes' });
    expect(await lireReprogrammation('A')).toBeUndefined();
    apiGet.mockResolvedValueOnce({ statusCode: 404, status: false, code: 'aucune_reprogrammation' });
    expect(await lireReprogrammation('A')).toBeNull();
    apiGet.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 404 }));
    expect(await lireReprogrammation('A/B')).toBeNull();
    expect(apiGet).toHaveBeenLastCalledWith('/users/orders/A%2FB/livraison-a-reprogrammer/');
  });

  test('seules les propositions encore ouvertes sont lues', async () => {
    getDetailCommandeServeur.mockResolvedValue({ status: true, data: { items: [
      { indisponible: null }, { indisponible: { proposition_id: 9, statut: 'ouverte' } }, { indisponible: { proposition_id: 8, statut: 'choisie' } }] } });
    apiGet.mockResolvedValue({ status: true, data: proposition() });
    expect((await lirePropositionsOuvertes('A')).map((p) => p.id)).toEqual([9]);
    expect(apiGet.mock.calls).toEqual([['/users/produit-indisponible/9/']]);
    getDetailCommandeServeur.mockResolvedValue({ status: true, data: { items: [{}] } }); // serveur plus ancien
    expect(await lirePropositionsOuvertes('A')).toBeNull();
  });

  test('code de retrait : seulement à retirer', async () => {
    apiGet.mockResolvedValueOnce({ status: true, data: { code: '4821', statut: 'a_retirer' } });
    expect(await lireCodeRetrait('A')).toBe('4821');
    apiGet.mockResolvedValueOnce({ status: true, data: { code: '4821', statut: 'retiree' } });
    expect(await lireCodeRetrait('A')).toBeNull();
  });

  test('réponse : jamais levée, délai dépassé = incertain, refus = code et message du serveur', async () => {
    apiJsonWithStatus.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'TIMEOUT' }));
    expect(await repondreProposition(9, {})).toMatchObject({ ok: false, incertain: true });
    apiJsonWithStatus.mockResolvedValueOnce(http(409, { status: false, code: 'rupture', message: 'Épuisé.' }));
    expect(await repondreProposition(9, {})).toMatchObject({ ok: false, code: 'rupture', message: 'Épuisé.', incertain: false });
    expect(apiJsonWithStatus).toHaveBeenCalledTimes(2);
  });
});

describe('code de retrait affiché', () => {
  const props = (ids, statuts) => ({ order: order(ids), statuts, t });
  test('plusieurs boutiques : un même code une seule fois ; une référence illisible ne cache pas les autres', async () => {
    apiGet.mockImplementation(async (u) => {
      if (u.includes('/C/')) throw new Error('réseau');
      return { status: true, data: { code: u.includes('/D/') ? '7777' : '4821', statut: 'a_retirer' } };
    });
    const p = props(['A', 'B', 'C', 'D']);
    expect(rendre(CodeRetrait, p)).toBeNull();
    await attendre();
    expect(textes(rendre(CodeRetrait, p)).split('\n')).toEqual([A('codeRetrait'), '4821', '7777']);
  });

  test('aucune référence : rien, aucun appel', async () => {
    rendre(CodeRetrait, props(undefined));
    await attendre();
    expect(rendre(CodeRetrait, props(undefined))).toBeNull();
    expect(apiGet).not.toHaveBeenCalled();
  });

  test('coupure au retour dans l’app : code gardé ; statut changé et retirée : code effacé', async () => {
    apiGet.mockResolvedValueOnce({ status: true, data: { code: '4821', statut: 'a_retirer' } });
    rendre(CodeRetrait, props(['A']));
    await attendre();
    apiGet.mockRejectedValueOnce(new Error('réseau'));
    mockApp.ecouteurs[0]('active');
    await attendre();
    expect(textes(rendre(CodeRetrait, props(['A'])))).toContain('4821');
    apiGet.mockResolvedValueOnce({ status: true, data: { code: '4821', statut: 'retiree' } });
    rendre(CodeRetrait, props(['A'], { A: { status: 'completed' } }));
    await attendre();
    expect(rendre(CodeRetrait, props(['A'], { A: { status: 'completed' } }))).toBeNull();
  });
});

describe('article indisponible', () => {
  const apresAction = jest.fn();
  const vue = () => rendre(PropositionIndisponible, { proposition: proposition(), t, apresAction });
  beforeEach(() => apresAction.mockReset());

  test('encart : une carte par proposition, rien hors connexion', async () => {
    getDetailCommandeServeur.mockImplementation(async (ref) => {
      if (ref === 'B') throw new Error('réseau');
      return { status: true, data: { items: [{ indisponible: { proposition_id: 9, statut: 'ouverte' } }] } };
    });
    apiGet.mockResolvedValue({ status: true, data: proposition() });
    const p = { order: order(['A', 'B']), t };
    expect(rendre(EncartIndisponible, p)).toEqual([]);
    await attendre();
    expect(rendre(EncartIndisponible, p).map((e) => e.props.proposition.id)).toEqual([9]);
  });

  test('remplacement : confirmé, envoyé une seule fois malgré un double appui, commande relue', async () => {
    expect(bouton(vue(), A('confirmerChoix')).props.disabled).toBe(true);
    expect(bouton(vue(), 'Cake').props.disabled).toBe(true);
    bouton(vue(), 'Pain au lait').props.onPress();
    const b = bouton(vue(), A('confirmerChoix'));
    b.props.onPress(); b.props.onPress();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(alerte()[1]).toContain(A('confirmerRemplacement', { article: 'Brioche', produit: 'Pain au lait' }));
    expect(apiJsonWithStatus).not.toHaveBeenCalled();
    apiJsonWithStatus.mockResolvedValue(http(200, { status: true, data: proposition({ statut: 'choisie', choisi: 'a', remboursement: { etat: 'en_cours', montant: '1.00' } }) }));
    appuyer(A('confirmerChoix'));
    bouton(vue(), A('confirmerChoix')).props.onPress();
    await attendre();
    expect(apiJsonWithStatus.mock.calls.map((c) => [c[0], c[1], c[2]])).toEqual([['POST', '/users/produit-indisponible/9/repondre/', { action: 'choisir', cle: 'a' }]]);
    expect(alerte()[0]).toBe(A('choixEnregistre'));
    expect(alerte()[1]).toContain('Pain au lait');
    expect(alerte()[1]).toMatch(/remboursement de 1,00/);
    expect(apresAction).toHaveBeenCalledTimes(1);
    expect(vue()).toBeNull();
  });

  const rembourser = () => {
    bouton(vue(), A('prefereRembourse')).props.onPress();
    bouton(vue(), A('confirmerChoix')).props.onPress();
  };

  test('remboursement abandonné : rien envoyé, on peut recommencer', () => {
    rembourser();
    appuyer(t('common.cancel'));
    expect(apiJsonWithStatus).not.toHaveBeenCalled();
    bouton(vue(), A('confirmerChoix')).props.onPress();
    expect(Alert.alert).toHaveBeenCalledTimes(2);
  });

  test('délai dépassé mais remboursé : état relu, pas d’échec annoncé', async () => {
    rembourser();
    apiJsonWithStatus.mockRejectedValue(new Error('délai'));
    apiGet.mockResolvedValue({ status: true, data: proposition({ statut: 'remboursee', remboursement: { etat: 'fait', montant: '6.00' } }) });
    appuyer(A('confirmerChoix'));
    await attendre();
    expect(alerte()[0]).toBe(A('choixEnregistre'));
    expect(apiJsonWithStatus).toHaveBeenCalledTimes(1);
    expect(vue()).toBeNull();
  });

  test('réponse perdue, proposition fermée sans choix : jamais annoncée enregistrée', async () => {
    rembourser();
    apiJsonWithStatus.mockRejectedValue(new Error('délai'));
    apiGet.mockResolvedValue({ status: true, data: proposition({ statut: 'expiree' }) });
    appuyer(A('confirmerChoix'));
    await attendre();
    expect(alerte().slice(0, 2)).toEqual([A('choixImpossible'), A('plusEnAttente')]);
    expect(vue()).toBeNull();
  });

  test('délai dépassé et toujours ouverte : message clair, rien de rejoué, encart gardé', async () => {
    rembourser();
    apiJsonWithStatus.mockRejectedValue(new Error('délai'));
    apiGet.mockRejectedValue(new Error('réseau'));
    appuyer(A('confirmerChoix'));
    await attendre();
    expect(alerte().slice(0, 2)).toEqual([A('choixImpossible'), A('nonConfirme')]);
    expect(apiJsonWithStatus).toHaveBeenCalledTimes(1);
    expect(bouton(vue(), A('confirmerChoix')).props.disabled).toBe(false);
  });

  test('refus du serveur : son message, choix décoché', async () => {
    rembourser();
    apiJsonWithStatus.mockResolvedValue(http(409, { status: false, code: 'rupture', message: 'Plus en stock.' }));
    apiGet.mockResolvedValue({ status: true, data: proposition() });
    appuyer(A('confirmerChoix'));
    await attendre();
    expect(alerte()[1]).toBe('Plus en stock.');
    expect(bouton(vue(), A('confirmerChoix')).props.disabled).toBe(true);
  });
});

describe('livraison à reprogrammer', () => {
  const vue = (d = reprog()) => rendre(LivraisonAReprogrammer, { reference: 'R1', donnees: d, t });

  test('encart : seulement une reprogrammation ouverte', async () => {
    apiGet.mockImplementation(async (u) => ({ status: true, data: reprog({ etat: u.includes('/A/') ? 'choisie' : 'ouverte' }) }));
    const p = { order: order(['A', 'B']), t };
    rendre(EncartReprogrammation, p);
    await attendre();
    expect(rendre(EncartReprogrammation, p).map((e) => e.props.reference)).toEqual(['B']);
  });

  test('créneau : jour et heure obligatoires, envoyés tels que proposés', async () => {
    bouton(vue(), 'Autre horaire').props.onPress();
    expect(bouton(vue(), A('confirmerChoix')).props.disabled).toBe(true);
    bouton(vue(), 'Mardi 5 janvier').props.onPress();
    bouton(vue(), '14:00 - 16:00').props.onPress();
    const b = bouton(vue(), A('confirmerChoix'));
    b.props.onPress(); b.props.onPress();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    apiJsonWithStatus.mockResolvedValue(http(200, { status: true, message: 'Livraison mardi.', data: { etat: 'choisie' } }));
    appuyer(A('confirmerChoix'));
    await attendre();
    expect(apiJsonWithStatus.mock.calls[0].slice(0, 3)).toEqual(['POST', '/users/orders/R1/livraison-a-reprogrammer/', { choix: 'autre_horaire', slot_start: 's2', slot_end: 'e2' }]);
    expect(alerte()).toEqual([A('choixEnregistre'), 'Livraison mardi.']);
    expect(vue()).toBeNull();
  });

  test('annuler : en dernier, confirmé, jamais envoyé si le client garde sa commande', async () => {
    const libelles = noeuds(vue()).filter((x) => x.props && x.props.accessibilityRole === 'radio').map((x) => x.props.accessibilityLabel);
    expect(libelles).toEqual(['Autre horaire', 'Retrait', 'Annuler et être remboursé']);
    bouton(vue(), 'Annuler et être remboursé').props.onPress();
    bouton(vue(), A('confirmerChoix')).props.onPress();
    expect(alerte()[1]).toBe(A('annulerMessage'));
    appuyer(A('garder'));
    expect(apiJsonWithStatus).not.toHaveBeenCalled();
    bouton(vue(), A('confirmerChoix')).props.onPress();
    apiJsonWithStatus.mockRejectedValue(new Error('délai'));
    apiGet.mockResolvedValue({ status: true, data: reprog({ etat: 'choisie', options: [], choix: { choix: 'annuler' } }) });
    appuyer(A('ouiAnnuler'));
    await attendre();
    expect(apiJsonWithStatus).toHaveBeenCalledTimes(1);
    expect(alerte()[0]).toBe(A('choixEnregistre'));
    expect(vue()).toBeNull();
  });

  test('délai dépassé, encore en cours chez le serveur : dit comme tel', async () => {
    bouton(vue(), 'Retrait').props.onPress();
    bouton(vue(), A('confirmerChoix')).props.onPress();
    apiJsonWithStatus.mockRejectedValue(new Error('délai'));
    apiGet.mockResolvedValue({ status: true, data: reprog({ etat: 'en_cours', options: [] }) });
    appuyer(A('confirmerChoix'));
    await attendre();
    expect(alerte()).toEqual([A('choixEnCours')]);
  });
});
