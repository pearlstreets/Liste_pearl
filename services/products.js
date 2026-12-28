import { apiGet } from './api';
import { CONFIG } from './config';
import { optionsDeLaFiche } from '../lib/variantes';
import { sansMotRepete } from '../lib/adresse';

// Base pour résoudre les chemins media relatifs (ex "/media/product_images/x.jpg")
// en URLs absolues. API_URL = ".../api/v1" → on retire le suffixe pour la racine.
const MEDIA_BASE = String(CONFIG.API_URL || '').replace(/\/api\/v1\/?$/, '');
function absolutizeUrl(u) {
  if (!u || typeof u !== 'string') return '';
  if (/^https?:\/\//i.test(u) || u.startsWith('data:')) return u; // déjà absolue
  return MEDIA_BASE + (u.startsWith('/') ? u : '/' + u);
}

// Get all categories. `query` permet d'ajouter ?page_size=... (l'endpoint est
// paginé à 10 par défaut, ce qui pourrait masquer une catégorie).
export async function getCategories(query = '') {
  const data = await apiGet('/admin/categories-list/' + (query || ''));
  if (Array.isArray(data)) return data;
  if (data.results) return data.results;
  if (data.data) return data.data;
  return [];
}

// Résout le category_id NUMÉRIQUE (requis dans l'URL /users/order/create/<company>/<category>/)
// à partir du slug porté par les items Boutiques (ex 'product_purchase'). Les produits
// n'exposent que le slug ; on mappe slug→id via /admin/categories-list/ (mis en cache
// module-level). Retourne null si introuvable (l'appelant garde alors le flux local).
let _categoryIdBySlug = null;
export async function resolveCategoryId(slug) {
  if (!slug) return null;
  if (!_categoryIdBySlug) {
    try {
      // page_size élevé : ne pas rater le slug s'il tombe en page 2 (défaut 10).
      const cats = await getCategories('?page_size=100');
      const map = {};
      (Array.isArray(cats) ? cats : []).forEach((c) => {
        const s = c?.slug || c?.category_slug || c?.categorySlug || c?.name;
        const id = c?.id ?? c?.category_id ?? c?.pk;
        if (s != null && id != null) map[String(s).toLowerCase()] = id;
      });
      if (Object.keys(map).length === 0) return null; // réponse d'erreur : relue au prochain essai
      _categoryIdBySlug = map;
    } catch (e) {
      _categoryIdBySlug = null;
      return null;
    }
  }
  return _categoryIdBySlug[String(slug).toLowerCase()] ?? null;
}

// Get subcategories for a category
export async function getSubcategories(categoryId) {
  const data = await apiGet(`/admin/subcategories/${categoryId}/`);
  if (Array.isArray(data)) return data;
  if (data.results) return data.results;
  return [];
}

// Get products for a company
export async function getCompanyProducts(companyId) {
  const data = await apiGet(`/userprofessional/get/products/?company_id=${companyId}`);
  if (Array.isArray(data)) return data;
  if (data.results) return data.results;
  if (data.data) return data.data;
  return [];
}

// Get a single product
export async function getProduct(productId) {
  return apiGet(`/userprofessional/get/products/${productId}/`);
}

// Get products and services for a company (user-facing endpoint)
export async function getCompanyProductsAndServices(companyId) {
  return apiGet(`/users/company/${companyId}/products-services/`);
}

// Search products across all companies
export async function searchProducts(query) {
  // The Marketplace API may not have a direct search endpoint,
  // so we fetch all products and filter client-side as fallback
  const data = await apiGet(`/userprofessional/get/products/`);
  const products = Array.isArray(data) ? data : data.results || data.data || [];

  if (!query) return products;

  const q = query.toLowerCase();
  return products.filter(
    (p) =>
      (p.productname && p.productname.toLowerCase().includes(q)) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (p.keywords && p.keywords.some((k) => k.toLowerCase().includes(q)))
  );
}

// Get all products (for building inventory)
export async function getAllProducts() {
  const data = await apiGet('/userprofessional/get/products/');
  if (Array.isArray(data)) return data;
  if (data.results) return data.results;
  if (data.data) return data.data;
  return [];
}

// Vrais shops Pearl Streets d'une catégorie racine (product_purchase / food_drink),
// groupés avec leurs produits publiés. Consommé par l'écran Boutiques.
// 1 endpoint (products-by-category) → on dédoublonne par company_id.
// parBoutique : au plus N annonces par boutique (sinon une boutique à gros
// catalogue remplit seule les pages). company : une seule boutique. Un serveur
// plus ancien ignore ces deux paramètres.
// onPremiere(boutiques) : appelé avec les boutiques de la 1re page dès qu'elle est lue, quand
// d'autres pages suivent (affichage des premières cartes sans attendre la liste complète).
export async function getShopsByCategory(slug = 'product_purchase', { pages = 3, pageSize = 100, parBoutique = 0, company = null, subcategory = null, onPremiere = null } = {}) {
  const byShop = new Map();
  const extra = (parBoutique > 0 ? `&par_boutique=${parBoutique}` : '')
    + (company !== null && company !== undefined ? `&company=${encodeURIComponent(String(company))}` : '')
    // Une seule sous-catégorie (coachs de Muscu : sports_coaching) ; ignoré par les anciens serveurs.
    + (subcategory ? `&subcategory=${encodeURIComponent(String(subcategory))}` : '');
  const lire = (page) => apiGet(`/users/products-by-category/${slug}/?page=${page}&page_size=${pageSize}${extra}`).catch(() => null);
  const lignes = (data) => (Array.isArray(data) ? data : (data && (data.results || data.data)) || []);
  // Page 1 d'abord (elle donne le total), puis toutes les suivantes EN MÊME
  // TEMPS : l'attente est celle de la page la plus lente, pas leur somme.
  const premiere = await lire(1);
  const total = (premiere && Number(premiere.count)) || 0;
  const nbPages = Math.min(pages, Math.max(1, Math.ceil(total / pageSize)));
  const suiteEnCours = nbPages > 1 ? Promise.all(Array.from({ length: nbPages - 1 }, (_, i) => lire(i + 2))) : Promise.resolve([]);
  const ajouterPage = (data) => {
    const rows = lignes(data);
    if (!rows.length) return;
    // Le backend peut renvoyer les images en tableau OU en chaîne, et parfois
    // en chemin relatif (/media/...) : on normalise vers la 1ʳᵉ URL absolue.
    const firstUrl = (v, fallback) => {
      let u = '';
      if (Array.isArray(v)) u = v.find((x) => typeof x === 'string' && x) || '';
      else if (typeof v === 'string') u = v;
      return absolutizeUrl(u) || fallback || '';
    };
    rows.forEach((p) => {
      const shopId = p.company_id;
      if (!shopId) return;
      if (!byShop.has(shopId)) {
        byShop.set(shopId, {
          id: shopId,
          name: p.company_name || 'Boutique',
          cover: firstUrl(p.company_cover_photo),
          address: sansMotRepete(p.company_address || ''),
          phone: p.company_phone || '',
          refCode: p.company_ref_code || '',
          openingHours: p.opening_hours || null,
          category: slug,
          products: [],
        });
      }
      const hasPromo = p.promotional_price != null && Number(p.promotional_price) > 0;
      byShop.get(shopId).products.push({
        id: p.id,
        name: p.name || 'Produit',
        price: Number(hasPromo ? p.promotional_price : p.price) || 0,
        basePrice: Number(p.price) || 0,
        promo: hasPromo,
        // image = tableau d'URLs côté backend → 1ʳᵉ image (fallback galerie).
        image: firstUrl(p.image, firstUrl(p.gallery)),
        description: p.description || '',
        subcategory: p.subcategory_name || p.subcategory_slug || '',
        subcategorySlug: p.subcategory_slug || '',
        // Options de la fiche : servies par la liste (customizationOptions,
        // backend récent) ; absentes = undefined, relues par getProductOptions.
        options: optionsDeLaFiche(p),
        // Plat d'un restaurant au seul sur place : pas d'achat en ligne
        // (champ absent des anciens serveurs = achetable, comme avant).
        surPlaceSeul: p.sur_place_seul === true,
        // Pas achetable en l'état : vente fermée, sur devis ou épuisé.
        venteFermee: p.vente_fermee === true || p.on_quote === true || p.epuise === true,
        // Code-barres (EAN/UPC) quand la boutique l'a saisi : retrouvé par le scan de Ma Liste.
        gtin: typeof p.gtin === 'string' || typeof p.gtin === 'number' ? String(p.gtin) : '',
      });
    });
    // Nombre réel d'annonces de chaque boutique quand la liste est bornée.
    const totaux = data && data.totaux_boutiques;
    if (totaux && typeof totaux === 'object') {
      byShop.forEach((shop, id) => {
        const n = Number(totaux[String(id)]);
        if (n > 0) shop.total = n;
      });
    }
  };
  ajouterPage(premiere);
  // Copie : les pages suivantes complètent encore les boutiques de la 1re.
  if (nbPages > 1 && typeof onPremiere === 'function' && byShop.size) {
    try {
      onPremiere(Array.from(byShop.values(), (sh) => ({ ...sh, products: [...sh.products] })));
    } catch {}
  }
  (await suiteEnCours).forEach(ajouterPage);
  return Array.from(byShop.values());
}

// ── Recherche serveur d'un article ──────────────────────────────────────────
// Route publique /users/search-tab/ (GET, JSON dans ?q=), la même que la recherche des apps : mot
// cherché (search_name), catégorie (category, slug), pages (page, page_size <= 100) ; elle accepte
// aussi latitude / longitude / max_distance / subcategories, mais aucun filtre par boutique.
// Mesures prod (12/12/2026) : 0,1 s quand la requête est déjà en cache serveur, 1 à 7 s à froid.
// Quand le mot n'a aucun vrai résultat, le serveur complète par des résultats approchants sans
// rapport (total 400 à 500) : au-delà de TOTAL_BRUIT, seule la 1re page est lue (les vrais
// résultats y passent en premier) ; le score de lib/matchProduct.js écarte le reste.
export const TOTAL_BRUIT = 200;
const TAILLE_PAGE_RECHERCHE = 40;

/** Annonces de la recherche serveur -> boutiques { id, name, ..., products }, même forme que getShopsByCategory. */
export function boutiquesDeRecherche(items, slug = 'product_purchase') {
  const byShop = new Map();
  const liste = Array.isArray(items) ? items : [];
  const url = (v) => {
    if (Array.isArray(v)) v = v.find((x) => typeof x === 'string' && x);
    return absolutizeUrl(typeof v === 'string' ? v : '');
  };
  const montant = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  for (const it of liste) {
    if (!it || typeof it !== 'object') continue;
    const c = it.company && typeof it.company === 'object' ? it.company : {};
    const shopId = c.id ?? c.companyId ?? it.company_id;
    const nom = it.item_name || it.productname || it.name;
    if (shopId === undefined || shopId === null || shopId === '' || !nom) continue;
    // Pas achetable : épuisé, vente fermée, sur devis, abonnement seul.
    if (it.epuise === true || it.vente_fermee === true || it.on_quote === true || it.abonnement_seul === true) continue;
    if (!byShop.has(shopId)) {
      const adr = c.automatic_address && typeof c.automatic_address === 'object' ? c.automatic_address.address || '' : '';
      byShop.set(shopId, {
        id: shopId,
        name: c.company_name || c.companyName || 'Boutique',
        cover: url(c.coverPhoto) || url(c.profilePhoto),
        address: sansMotRepete(adr),
        phone: '',
        refCode: c.ref_code || '',
        openingHours: null,
        category: slug,
        products: [],
      });
    }
    const promo = montant(it.promotionalPrice) > 0;
    const co = it.customizationOptions && typeof it.customizationOptions === 'object' ? it.customizationOptions : {};
    byShop.get(shopId).products.push({
      id: it.id ?? it.item_id,
      name: nom,
      price: montant(promo ? it.promotionalPrice : it.price),
      basePrice: montant(it.price),
      promo,
      image: url(it.image_url) || url(it.ProductImage) || url(it.galleryImage),
      description: it.description || '',
      subcategory: it.subcategory_name || it.subcategory_slug || '',
      subcategorySlug: it.subcategory_slug || '',
      options: optionsDeLaFiche(it),
      surPlaceSeul: it.sur_place_seul === true,
      gtin: typeof it.gtin === 'string' || typeof it.gtin === 'number' ? String(it.gtin) : '',
      // Marque connue : elle ne compte pas comme mot de tête dans le rapprochement.
      brand: typeof co.brandName === 'string' ? co.brandName : typeof co.brand_name === 'string' ? co.brand_name : '',
    });
  }
  return Array.from(byShop.values());
}

/**
 * Produits d'une catégorie qui répondent à un mot (recherche serveur) : [boutiques]. Ne lève jamais :
 * [] si le serveur ne répond pas. `maxPages` pages de 40 au plus (les suivantes seulement si le
 * total reste sous TOTAL_BRUIT).
 */
export async function searchShopProducts(terme, { slug = 'product_purchase', maxPages = 3 } = {}) {
  const mot = String(terme || '').trim();
  if (!mot) return [];
  const lire = (page) => {
    const q = JSON.stringify({ content_type: 'product', search_name: mot, category: slug, page, page_size: TAILLE_PAGE_RECHERCHE });
    return apiGet(`/users/search-tab/?q=${encodeURIComponent(q)}&lang=fr`).catch(() => null);
  };
  const lignes = (d) => (d && d.data && Array.isArray(d.data.items) ? d.data.items : []);
  const premiere = await lire(1);
  let items = lignes(premiere);
  const total = (premiere && premiere.pagination && Number(premiere.pagination.total)) || 0;
  if (items.length && total > TAILLE_PAGE_RECHERCHE && total <= TOTAL_BRUIT) {
    const nb = Math.min(maxPages, Math.ceil(total / TAILLE_PAGE_RECHERCHE));
    const suite = nb > 1 ? await Promise.all(Array.from({ length: nb - 1 }, (_, i) => lire(i + 2))) : [];
    suite.forEach((d) => {
      items = items.concat(lignes(d));
    });
  }
  return boutiquesDeRecherche(items, slug);
}

// Catalogue complet d'une boutique (ouverture de sa fiche). null si illisible.
export async function getShopCatalogue(slug, companyId) {
  const shops = await getShopsByCategory(slug, { company: companyId });
  const shop = shops.find((x) => String(x.id) === String(companyId));
  return shop ? shop.products : null;
}

// ── Options (déclinaisons) d'une fiche ──────────────────────────────────────
// La liste products-by-category ne porte pas customizationOptions : on les lit
// dans les produits de la boutique (1 appel par boutique, gardé 60 s), sinon
// dans la fiche du produit. Retourne { libelle, options: [{ id, title, stock }] }
// ou null si rien n'a pu être lu (l'article part alors sans option, comme avant).
const OPTIONS_TTL_MS = 60 * 1000;
const _optionsParBoutique = new Map(); // companyId -> { at, promise }

function _produitsDeLaBoutique(data) {
  const out = [];
  if (!data || typeof data !== 'object') return out;
  const ajouter = (arr) => {
    if (Array.isArray(arr)) arr.forEach((p) => p && typeof p === 'object' && out.push(p));
  };
  ajouter(data.products);
  ajouter(data.orphan_products);
  (Array.isArray(data.folders) ? data.folders : []).forEach((f) => ajouter(f && f.products));
  return out;
}

function _optionsDeLaBoutique(companyId) {
  const cle = String(companyId);
  const deja = _optionsParBoutique.get(cle);
  if (deja && Date.now() - deja.at < OPTIONS_TTL_MS) return deja.promise;
  const promise = (async () => {
    const data = await apiGet(`/users/company/${encodeURIComponent(cle)}/products-services/`);
    const parProduit = new Map();
    _produitsDeLaBoutique(data).forEach((p) => {
      const o = optionsDeLaFiche(p);
      if (p.id !== undefined && p.id !== null && o !== undefined) parProduit.set(String(p.id), o);
    });
    return parProduit;
  })();
  _optionsParBoutique.set(cle, { at: Date.now(), promise });
  promise.catch(() => _optionsParBoutique.delete(cle));
  return promise;
}

// Préchargement à l'ouverture d'une boutique : l'ajout est ensuite immédiat.
export function prefetchShopOptions(companyId) {
  if (companyId === undefined || companyId === null) return;
  _optionsDeLaBoutique(companyId).catch(() => {});
}

export async function getProductOptions(productId, companyId) {
  if (productId === undefined || productId === null) return null;
  if (companyId !== undefined && companyId !== null) {
    try {
      const o = (await _optionsDeLaBoutique(companyId)).get(String(productId));
      if (o) return o;
    } catch (_) {
      /* repli sur la fiche du produit */
    }
  }
  try {
    const res = await apiGet(`/users/product-purchase/${encodeURIComponent(productId)}/?key=1`);
    const o = optionsDeLaFiche(res && res.data);
    return o === undefined ? null : o;
  } catch (_) {
    return null;
  }
}
