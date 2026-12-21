import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18nManager, DevSettings, InteractionManager } from 'react-native';
import { appliquerSensEcriture } from './lib/sensEcriture';

// Textes chargés à la demande (13 fichiers d'environ 200 Ko) : au démarrage,
// seulement la langue courante et l'anglais (langue de secours), les autres
// au changement de langue (Profil > Langue), sans attente (lecture synchrone).
const CHARGEURS = {
  fr: () => require('./locales/fr.json'),
  en: () => require('./locales/en.json'),
  es: () => require('./locales/es.json'),
  zh: () => require('./locales/zh.json'),
  ar: () => require('./locales/ar.json'),
  de: () => require('./locales/de.json'),
  nl: () => require('./locales/nl.json'),
  it: () => require('./locales/it.json'),
  pt: () => require('./locales/pt.json'),
  ja: () => require('./locales/ja.json'),
  th: () => require('./locales/th.json'),
  sv: () => require('./locales/sv.json'),
  ru: () => require('./locales/ru.json'),
};

// L'anglais (secours) n'est pas lu au démarrage quand la langue de l'appareil est une autre :
// toutes les locales sont complètes (test i18n-locales-completes), le secours ne sert donc
// qu'en filet de sécurité. Il est chargé après les interactions, ou tout de suite si
// on passe à l'anglais avant (voir chargerAnglais).
let anglaisDiffere = false;
let anglaisCharge = true;

const chargeurTextes = {
  type: 'backend',
  init() {},
  read(langue, _espace, rendre) {
    if (langue === 'en' && anglaisDiffere) {
      rendre(null, {});
      return;
    }
    const charger = CHARGEURS[langue];
    if (!charger) {
      rendre(null, {});
      return;
    }
    try {
      rendre(null, charger());
    } catch (e) {
      rendre(e, false);
    }
  },
};

// Pluriels (« 1 produit », « 3 منتجات », « 5 товаров ») : i18next choisit la forme avec
// Intl.PluralRules (format v4 : cle_zero, _one, _two, _few, _many, _other). Si le moteur JS
// n'a pas Intl.PluralRules, ou une version sans les regles de l'arabe, i18next se rabat sur
// « one » pour 1 et « other » sinon : faux en arabe et en russe. Regles de secours ci-dessous,
// d'apres CLDR, pour les 13 langues de l'app (nombres entiers ; decimaux en « other »,
// sauf fr et pt ou 0 a 1,99 restent au singulier).
const CATEGORIES_PLURIEL = {
  ar: ['zero', 'one', 'two', 'few', 'many', 'other'],
  ru: ['one', 'few', 'many', 'other'],
  fr: ['one', 'many', 'other'],
  es: ['one', 'many', 'other'],
  it: ['one', 'many', 'other'],
  pt: ['one', 'many', 'other'],
  en: ['one', 'other'],
  de: ['one', 'other'],
  nl: ['one', 'other'],
  sv: ['one', 'other'],
  zh: ['other'],
  ja: ['other'],
  th: ['other'],
};

function languePluriel(locale) {
  const code = String((Array.isArray(locale) ? locale[0] : locale) || 'en').toLowerCase().split(/[-_]/)[0];
  return CATEGORIES_PLURIEL[code] ? code : 'en';
}

export function categoriePluriel(locale, nombre) {
  const lang = languePluriel(locale);
  const n = Math.abs(Number(nombre));
  if (!Number.isFinite(n)) return 'other';
  const entier = Number.isInteger(n);
  const i = Math.floor(n);
  const million = entier && i !== 0 && i % 1000000 === 0;
  switch (lang) {
    case 'zh': case 'ja': case 'th':
      return 'other';
    case 'fr': case 'pt':
      if (i === 0 || i === 1) return 'one';
      return million ? 'many' : 'other';
    case 'es': case 'it':
      if (n === 1) return 'one';
      return million ? 'many' : 'other';
    case 'ru': {
      if (!entier) return 'other';
      const d = i % 10, c = i % 100;
      if (d === 1 && c !== 11) return 'one';
      if (d >= 2 && d <= 4 && (c < 12 || c > 14)) return 'few';
      return 'many';
    }
    case 'ar': {
      if (!entier) return 'other';
      if (n === 0) return 'zero';
      if (n === 1) return 'one';
      if (n === 2) return 'two';
      const c = n % 100;
      if (c >= 3 && c <= 10) return 'few';
      if (c >= 11) return 'many';
      return 'other';
    }
    default:
      return n === 1 ? 'one' : 'other';
  }
}

class PluralRulesDeSecours {
  constructor(locale, options) {
    this.langue = languePluriel(locale);
    this.ordinal = !!(options && options.type === 'ordinal');
  }
  select(nombre) {
    return this.ordinal ? 'other' : categoriePluriel(this.langue, nombre);
  }
  resolvedOptions() {
    return {
      locale: this.langue,
      type: this.ordinal ? 'ordinal' : 'cardinal',
      pluralCategories: this.ordinal ? ['other'] : CATEGORIES_PLURIEL[this.langue].slice(),
    };
  }
  static supportedLocalesOf(locales) {
    return [].concat(locales || []).filter((l) => CATEGORIES_PLURIEL[String(l).toLowerCase().split(/[-_]/)[0]]);
  }
}

// Installe les regles de secours si Intl.PluralRules manque ou ne connait pas l'arabe
// et le russe. Rend true si elles ont ete installees.
export function installerPluralRulesDeSecours(global = globalThis) {
  try {
    const PR = global.Intl && global.Intl.PluralRules;
    if (typeof PR === 'function'
      && new PR('ar').select(3) === 'few'
      && new PR('ru').select(5) === 'many') return false;
  } catch (_) { /* regles de secours ci-dessous */ }
  try {
    if (!global.Intl) global.Intl = {};
    global.Intl.PluralRules = PluralRulesDeSecours;
    return true;
  } catch (_) {
    return false;
  }
}
installerPluralRulesDeSecours();

// Get the device locale safely and map to a supported language
const SUPPORTED_LANGUAGES = Object.keys(CHARGEURS); // ['fr','en','es','zh','ar','de','nl','it','pt','ja','th','sv','ru']
// (Localization.locale n'existe plus dans expo-localization : toujours l'anglais).
function langueAppareil() {
  try {
    const [premiere] = Localization.getLocales();
    return (premiere && (premiere.languageTag || premiere.languageCode)) || 'en';
  } catch (_) {
    return 'en';
  }
}
const deviceLocale = langueAppareil();
const deviceLang = deviceLocale.toLowerCase().split(/[-_]/)[0]; // e.g. 'zh-Hans-CN' → 'zh'
const initialLanguage = SUPPORTED_LANGUAGES.includes(deviceLang) ? deviceLang : 'en';

anglaisDiffere = initialLanguage !== 'en';
anglaisCharge = !anglaisDiffere;

i18n
  .use(chargeurTextes)
  .use(initReactI18next)
  .init({
    // Chargement synchrone : textes prêts dès la fin de init(), comme avant.
    initAsync: false,
    lng: initialLanguage,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false
    },
  });

// Charge le vrai fichier anglais (une seule fois, synchrone) dans le bundle laissé vide au démarrage.
function chargerAnglais() {
  if (anglaisCharge) return;
  anglaisCharge = true;
  anglaisDiffere = false;
  try {
    i18n.addResourceBundle('en', 'translation', CHARGEURS.en(), true, false);
  } catch (_) {
    anglaisCharge = false;
  }
}

// Tout changement de langue (vers l'anglais surtout) passe d'abord par le chargement de l'anglais.
const changerLangueOrigine = i18n.changeLanguage.bind(i18n);
i18n.changeLanguage = (...args) => {
  chargerAnglais();
  return changerLangueOrigine(...args);
};

if (!anglaisCharge) {
  // Après le premier affichage ; filet de temps si les interactions ne se terminent jamais.
  let lance = false;
  const lancer = () => { if (!lance) { lance = true; chargerAnglais(); } };
  try {
    InteractionManager.runAfterInteractions(lancer);
  } catch (_) { /* filet ci-dessous */ }
  setTimeout(lancer, 4000);
}

// Recharge le JS pour appliquer le sens d'écriture (droite à gauche en arabe).
function rechargerApp() {
  if (__DEV__) {
    DevSettings.reload();
    return Promise.resolve();
  }
  return require('expo-updates').reloadAsync();
}

// Onglet à rouvrir après le rechargement dû au changement de sens d'écriture
// (Profil > Langue) : sinon l'app repart sur « Ma Liste ».
export const CLE_ONGLET_APRES_RECHARGEMENT = 'APP_TAB_AFTER_RELOAD';
let ongletApresRechargement = null;
export function definirOngletApresRechargement(nom) {
  ongletApresRechargement = nom || null;
}

function appliquerSens(lang, sauverLangue) {
  return appliquerSensEcriture(lang, {
    I18nManager,
    storage: AsyncStorage,
    recharger: async () => {
      // La langue choisie doit être enregistrée avant le rechargement,
      // sinon l'ancienne revient au redémarrage.
      if (sauverLangue) await AsyncStorage.setItem('APP_LANGUAGE', lang);
      if (ongletApresRechargement) {
        try { await AsyncStorage.setItem(CLE_ONGLET_APRES_RECHARGEMENT, ongletApresRechargement); } catch (_) {}
      }
      await rechargerApp();
    },
  });
}

// Restore saved language preference
AsyncStorage.getItem('APP_LANGUAGE').then(async lang => {
  if (lang && CHARGEURS[lang]) {
    await i18n.changeLanguage(lang);
  }
}).catch(() => {}).then(() => {
  // Sens de la langue effective au démarrage, puis à chaque changement de langue
  // (premier lancement, Profil > Langue).
  appliquerSens(i18n.language, false);
  i18n.on('languageChanged', (lng) => {
    appliquerSens(lng, true).finally(() => { ongletApresRechargement = null; });
  });
});

export default i18n;
