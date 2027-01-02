// Partage de listes de courses — appels API (backend marketplace app-prod).
// Voir Backend/Marketplace/UserApp/views_shared_lists.py.

import { apiGet, apiPost, apiDelete, apiJsonWithStatus } from './api';

// --- Ma liste (synchro serveur pour le partage) ---
// `baseVersion` (data.version lue juste avant) : le serveur refuse l'écriture en 409
// { status:false, data:{ items, version } } si la liste a changé depuis. Sans version
// (ancien serveur), rien n'est envoyé en plus.
export const syncMyList = (items, title = '', baseVersion) =>
  apiPost('/users/my-list/', {
    items,
    title,
    // Cette app connaît `assigne` (article confié) : le serveur prend sa valeur telle quelle.
    gere_assigne: true,
    // De même pour `precision` : absente, elle a été retirée ici.
    gere_precision: true,
    ...(typeof baseVersion === 'number' && Number.isFinite(baseVersion) ? { base_version: baseVersion } : {}),
  });

export const getMyList = () => apiGet('/users/my-list/');

// Versions seules de ma liste et des listes reçues (liste en direct).
// -> { ok, status, data } (data : { status, data: { mine, lists: { [share_id]: version }, granted, interval_ms } } ;
// 404 : serveur plus ancien).
export const getVersionsListes = () =>
  apiJsonWithStatus('GET', '/users/list-share/versions/', undefined, { timeoutMs: 10000 });

// --- Partage ---
// Envoyer une demande de partage de MA liste à un user (email ou pseudo).
export const sendShareRequest = (identifier) =>
  apiPost('/users/list-share/request/', { identifier });

// Mes demandes reçues en attente.
export const getIncomingRequests = () => apiGet('/users/list-share/incoming/');

// Répondre à une demande reçue : action = 'accept' | 'reject'.
export const respondRequest = (requestId, action) =>
  apiPost('/users/list-share/respond/', { request_id: requestId, action });

// Retirer un partage que J'AI accordé (par email/pseudo).
export const revokeShare = (identifier) =>
  apiPost('/users/list-share/revoke/', { identifier });

// Quitter la liste reçue de `ownerId` (ses listes nommées partent avec). -> { ok, status, data } ; 404 : serveur plus ancien.
export const quitterListe = (ownerId) =>
  apiJsonWithStatus('POST', '/users/list-share/leave/', { owner_id: ownerId });

// Les listes que d'autres m'autorisent à consulter. Serveur récent : chaque liste porte
// version et can_edit (true si le partage est accepté) ; sans can_edit, lecture seule.
export const getSharedWithMe = () => apiGet('/users/list-share/shared-with-me/');

// Modifier la liste partagée par `ownerId` (can_edit). ops (50 au plus) :
// { op:'add', item:{ name, qty, unit, precision? } } | { op:'toggle', name, crossed } | { op:'remove', name }
// | { op:'qty', name, qty } | { op:'assign', name, to: id|null } (seulement si la liste porte `members`)
// | { op:'precision', name, precision: texte ou '', unit? } (seulement si la liste porte `precisions: true`) ; articles identifiés par leur nom normalisé.
// -> { ok, status, data } (data : { status, data:{ items, version } } ; 403 : plus de partage).
export const editSharedList = (ownerId, ops) =>
  apiJsonWithStatus('POST', '/users/list-share/edit/', { owner_id: ownerId, ops });

// Rendre visible (ou non) une de mes listes nommées aux personnes qui ont accès à « Ma liste » (lecture seule).
// À appeler une fois les listes puis « Ma liste » synchronisées : le serveur la lit sur le compte (404 sinon).
// -> { status, data: { list_id, shared, shared_lists: [id] } } ; l'état courant est dans getMyList().
export const partagerListeNommee = (listId, shared) =>
  apiPost('/users/list-share/lists/', { list_id: String(listId), shared: !!shared });

// Les personnes à qui J'AI donné accès à ma liste (+ demandes en attente).
// Réponse : { data: { accepted: [{share_id, user}], pending: [...], count } }
export const getGrantedShares = () => apiGet('/users/list-share/granted/');

// Recherche d'utilisateurs pour l'autocomplétion du partage.
// `users-list/` liste TOUS les comptes de la marketplace (hors bannis/suspendus
// et soi-même), sans exclure les profils incomplets, et ne requiert pas d'être
// connecté. Recherche par @pseudo / display_name uniquement (jamais nom réel).
// Réponse : { statusCode, data: [ { id, username, firstName, profileImage } ] }
export const searchUsers = (query) =>
  apiGet(`/users/users-list/?search=${encodeURIComponent(query || '')}&page_size=8`);

// --- Blocage ---
export const getBlocks = () => apiGet('/users/block/');
export const blockUser = (identifier) => apiPost('/users/block/', { identifier });
export const blockUserById = (userId) => apiPost('/users/block/', { user_id: userId });
export const unblockUser = (identifier) => apiDelete('/users/block/', { identifier });

// Profil Pearl Streets public d'un utilisateur (par pseudo), pour le pop-up
// « Qui a accès à ma liste ». Réponse : { user: { username, display_name,
// profileImage, bio, followers_count, following_count, ... } }
export const getPublicProfile = (username) =>
  apiGet(`/users/get-users-profile-by-barcode/${encodeURIComponent(username || '')}/`);
