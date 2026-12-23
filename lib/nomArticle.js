// Nom d'un article de Ma Liste dans la langue de l'app. Le nom ENREGISTRÉ ne change jamais (c'est lui que la
// synchro, le partage et la coche après achat comparent) : seuls l'affichage et la recherche de produits suivent
// la langue. Concernés : les essentiels (« Leite » ajouté en portugais s'affiche « Lait » en français) et les
// ingrédients venus de Menus (menusKey). Un nom tapé par la personne reste tel quel.
const CLES = ['lait', 'oeufs', 'pain', 'beurre', 'pates', 'riz', 'fruits', 'legumes'];

// Copie de listScreen.essentiels des 13 langues (l'app n'en charge que deux) ; égalité vérifiée par
// __tests__/nom-article-langues.test.js.
export const NOMS_ESSENTIELS = {
  fr: ['Lait', 'Oeufs', 'Pain', 'Beurre', 'Pâtes', 'Riz', 'Fruits', 'Légumes'],
  en: ['Milk', 'Eggs', 'Bread', 'Butter', 'Pasta', 'Rice', 'Fruit', 'Vegetables'],
  es: ['Leche', 'Huevos', 'Pan', 'Mantequilla', 'Pasta', 'Arroz', 'Fruta', 'Verduras'],
  zh: ['牛奶', '鸡蛋', '面包', '黄油', '意面', '大米', '水果', '蔬菜'],
  ar: ['حليب', 'بيض', 'خبز', 'زبدة', 'معكرونة', 'أرز', 'فواكه', 'خضروات'],
  de: ['Milch', 'Eier', 'Brot', 'Butter', 'Nudeln', 'Reis', 'Obst', 'Gemüse'],
  nl: ['Melk', 'Eieren', 'Brood', 'Boter', 'Pasta', 'Rijst', 'Fruit', 'Groenten'],
  it: ['Latte', 'Uova', 'Pane', 'Burro', 'Pasta', 'Riso', 'Frutta', 'Verdure'],
  pt: ['Leite', 'Ovos', 'Pão', 'Manteiga', 'Massa', 'Arroz', 'Fruta', 'Legumes'],
  ja: ['牛乳', '卵', 'パン', 'バター', 'パスタ', '米', '果物', '野菜'],
  th: ['นม', 'ไข่', 'ขนมปัง', 'เนย', 'พาสต้า', 'ข้าวสาร', 'ผลไม้', 'ผัก'],
  sv: ['Mjölk', 'Ägg', 'Bröd', 'Smör', 'Pasta', 'Ris', 'Frukt', 'Grönsaker'],
  ru: ['Молоко', 'Яйца', 'Хлеб', 'Сливочное масло', 'Макароны', 'Рис', 'Фрукты', 'Овощи'],
};

// Mots qui veulent dire autre chose dans une autre langue (« Latte », « Pan », « Verdure »…) : traduits seulement
// si l'article vient du bouton « Ajouter les essentiels » (champ `essentiel`), jamais d'après le seul nom.
const AMBIGUS = new Set(['latte', 'pan', 'legumes', 'ris', 'verdure', '野菜', '米']);

const normal = (s) => String(s || '').trim().toLowerCase();
const codeLangue = (l) => {
  const c = String(l || '').toLowerCase().split(/[-_]/)[0];
  return NOMS_ESSENTIELS[c] ? c : 'en';
};

const PAR_NOM = new Map();
Object.values(NOMS_ESSENTIELS).forEach((noms) =>
  noms.forEach((n, i) => {
    if (!AMBIGUS.has(normal(n)) && !PAR_NOM.has(normal(n))) PAR_NOM.set(normal(n), i);
  })
);

/** Nom d'un essentiel (texte seul, historique) dans la langue `langue` ; autre nom : inchangé. */
export function nomEssentiel(nom, langue) {
  const noms = NOMS_ESSENTIELS[codeLangue(langue)];
  if (noms.some((n) => normal(n) === normal(nom))) return nom;
  const i = PAR_NOM.get(normal(nom));
  return i === undefined ? nom : noms[i];
}

const rangEssentiel = (it) => {
  if (it.essentiel && it.matchFor === it.name) {
    const i = CLES.indexOf(it.essentiel);
    if (i >= 0) return i;
  }
  const i = PAR_NOM.get(normal(it.name));
  return i === undefined ? -1 : i;
};

/** Nom à montrer pour un article de liste, dans la langue `langue`. Ne lève jamais. */
export function nomAffiche(it, langue) {
  const nom = String((it && it.name) || '');
  if (!nom || !langue) return nom;
  try {
    // Ingrédient venu de Menus et jamais renommé : son nom dans la langue de l'app.
    if (it.menusKey && (it.matchFor === it.name || it.menusPackFor === it.name)) {
      const v = require('./menus/recipes').getTexts(codeLangue(langue)).ingredientName(it.menusKey);
      // « Ail (gousse) » vendu à la tête est enregistré « Ail » : même coupe dans l'autre langue.
      if (v && v !== it.menusKey) return /[)）]\s*$/.test(nom) ? v : v.replace(/\s*[(（][^()（）]*[)）]\s*$/, '').trim() || v;
      return nom;
    }
    if (it.essentiel && it.matchFor === it.name) {
      const i = rangEssentiel(it);
      if (i >= 0) return NOMS_ESSENTIELS[codeLangue(langue)][i];
    }
    return nomEssentiel(nom, langue);
  } catch {
    return nom;
  }
}

/** Champs de correspondance avec les produits (noms français) : ceux de l'article, sinon ceux d'un essentiel. */
export function champsCorrespondance(it) {
  if (!it) return {};
  if (Array.isArray(it.matchNames) && it.matchNames.length && it.matchFor === it.name)
    return { matchNames: it.matchNames, matchFor: it.name };
  const i = rangEssentiel(it);
  const fr = i >= 0 ? NOMS_ESSENTIELS.fr[i] : null;
  return fr && normal(fr) !== normal(it.name) ? { matchNames: [fr], matchFor: it.name } : {};
}

/**
 * Ajouts dont l'article est déjà dans la liste sous le nom d'une autre langue (« Lait » tapé, « Leite » présent) :
 * le nom enregistré est repris, pour que la quantité s'additionne au lieu de créer un doublon.
 */
export function reprendreNoms(ajouts, items, langue) {
  const liste = Array.isArray(items) ? items : [];
  return (Array.isArray(ajouts) ? ajouts : []).map((a) => {
    if (!a || !a.name || liste.some((it) => it && normal(it.name) === normal(a.name))) return a;
    const deja = liste.find((it) => it && normal(nomAffiche(it, langue)) === normal(a.name));
    return deja ? { ...a, name: deja.name } : a;
  });
}
