// Marges sûres communes : encoche / Dynamic Island en haut, barre d'accueil iOS et barre
// Android (3 boutons ou geste, app en edge-to-edge) en bas. Fonctions pures : la page lit
// les zones avec useSafeAreaInsets() (fournisseur posé dans index.js, valable aussi dans
// les Modal) puis calcule ses marges ici, une seule fois.
export const BAS_MIN = 12;

// Marge sous le dernier bouton d'une feuille, d'une page plein écran ou d'un pied fixe.
export const basSur = (zones, min = BAS_MIN) => Math.max((zones && zones.bottom) || 0, min);

// Marge au-dessus du premier élément touchable (croix, retour, poignée).
export const hautSur = (zones, min = 0) => Math.max((zones && zones.top) || 0, min);
