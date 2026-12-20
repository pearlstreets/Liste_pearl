// Demandes adressées à l'onglet Acheter avant son montage (ou avant le chargement de
// son module, chargé à la première ouverture : app/MainNavigator.js). Ce petit module
// est importé au démarrage par la barre d'onglets, si bien que l'évènement émis par
// le Profil (Favoris, Mes commandes) juste avant la navigation n'est jamais perdu.
import { DeviceEventEmitter } from 'react-native';

export const EVT_OUVRIR_FAVORIS = 'OUVRIR_FAVORIS';
export const EVT_MES_COMMANDES = 'OUVRIR_MES_COMMANDES';

// favoris : ouverture des Favoris demandée ; commandes : heure de la demande « Mes commandes ».
export const attentesAcheter = { favoris: false, commandes: 0 };

DeviceEventEmitter.addListener(EVT_OUVRIR_FAVORIS, () => { attentesAcheter.favoris = true; });
DeviceEventEmitter.addListener(EVT_MES_COMMANDES, () => { attentesAcheter.commandes = Date.now(); });
