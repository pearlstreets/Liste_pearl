// Langue de l'app -> code de langue complet attendu par la dictée et la lecture à voix haute.
const CODES = {
  fr: 'fr-FR',
  en: 'en-US',
  es: 'es-ES',
  de: 'de-DE',
  it: 'it-IT',
  nl: 'nl-NL',
  pt: 'pt-PT',
  ru: 'ru-RU',
  ar: 'ar-SA',
  ja: 'ja-JP',
  zh: 'zh-CN',
  sv: 'sv-SE',
  th: 'th-TH',
};

/** 'fr' -> 'fr-FR' ; un code déjà complet ('fr-CA') est gardé ; inconnu -> 'en-US'. */
export function langueComplete(lang) {
  const s = typeof lang === 'string' ? lang.trim() : '';
  if (/^[a-z]{2,3}[-_][A-Za-z]{2,4}$/.test(s)) return s.replace('_', '-');
  const court = s.slice(0, 2).toLowerCase();
  return CODES[court] || 'en-US';
}
