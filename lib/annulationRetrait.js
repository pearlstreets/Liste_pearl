// Annulation par le client d'une commande en retrait / drive. Le serveur
// décide (POST /users/orders/cancel/<commande>/, HTTP 200 même en refus) ; le
// remboursement annoncé est celui qu'il rend, jamais une promesse de l'app.
// Fonctions pures, sans lever.

const ANNULABLES = ['paid', 'new_order', 'new order', 'pending', 'confirmed', 'accepted'];

/** Statut réel lu dans le détail serveur : { status, payee, remboursee, mode }, ou null. */
export function etatDetail(detail) {
  const d = detail && detail.status !== false && detail.data && typeof detail.data === 'object' ? detail.data : null;
  if (!d) return null;
  return { status: String(d.raw_status || d.status || '').trim().toLowerCase(), payee: d.is_paid === true, remboursee: d.is_refunded === true, mode: String(d.delivery_method || '').trim().toLowerCase() };
}

/** Commandes du serveur pas encore annulées (une boutique peut avoir refusé, l'autre non). */
export function idsAAnnuler(order, etats) {
  const ids = order && Array.isArray(order.marketplaceOrderIds) ? order.marketplaceOrderIds : [];
  return ids.filter((id) => !(etats && etats[String(id)] && etats[String(id)].status === 'cancelled'));
}

/** Bouton montré : retrait ou drive confirmé par le serveur (`click_collect`), payé, pas encore en préparation. `etats` = { [order_id]: etatDetail }. */
export function annulationRetraitPossible(order, etats) {
  if (!order || order.mode !== 'collect' || order.cancelRefused || order.annulee) return false;
  const ids = idsAAnnuler(order, etats);
  return ids.length > 0 && ids.every((id) => {
    const e = etats && etats[String(id)];
    return !!e && e.mode === 'click_collect' && e.payee && !e.remboursee && ANNULABLES.includes(e.status);
  });
}

const REFUS = {
  preparation_started: 'cancel.tooLate',
  cancellation_deadline_passed: 'cancel.delaiPasse',
  order_not_cancellable: 'cancel.dejaTerminee',
  delivery_in_progress: 'cancel.dejaPartie',
};
const ECHEC = { ok: false, cle: 'cancel.failed', definitif: false };

/** Réponse de l'annulation : { ok: true, cle, montant } ou { ok: false, cle, definitif }. */
export function lireAnnulationRetrait(rep) {
  if (!rep || typeof rep !== 'object' || rep.status !== true) {
    const cle = rep && REFUS[rep.reason];
    return cle ? { ok: false, cle, definitif: true } : ECHEC;
  }
  const r = rep.refund && typeof rep.refund === 'object' ? rep.refund : null;
  if (!r) return { ok: true, cle: 'cancel.annulee', montant: null };
  if (r.admin_review || r.error || r.ok === false) return { ok: true, cle: 'cancel.remboursementEnAttente', montant: null };
  const montant = r.refunded_amount === undefined || r.refunded_amount === null || r.refunded_amount === '' ? NaN : Number(r.refunded_amount);
  if (r.ok === true && montant > 0) return { ok: true, cle: 'cancel.rembourse', montant };
  if (r.ok === true && r.attempted === false && montant === 0) return { ok: true, cle: 'cancel.sansRemboursement', montant: 0 };
  return { ok: true, cle: 'cancel.annulee', montant: null };
}

/** Bilan d'une commande locale qui regroupe plusieurs commandes du serveur. */
export function bilanAnnulation(resultats) {
  const l = Array.isArray(resultats) ? resultats : [];
  if (!l.length) return ECHEC;
  if (l.length === 1) return l[0];
  if (l.every((r) => !r.ok)) return l[0];
  if (l.some((r) => !r.ok)) return { ok: false, cle: 'cancel.partielle', definitif: false };
  const pire = ['cancel.remboursementEnAttente', 'cancel.annulee'].find((c) => l.some((r) => r.cle === c));
  if (pire) return { ok: true, cle: pire, montant: null };
  const montant = l.reduce((s, r) => s + (r.montant || 0), 0);
  return { ok: true, cle: montant > 0 ? 'cancel.rembourse' : 'cancel.sansRemboursement', montant };
}

/** Texte de confirmation d'après l'aperçu du serveur (une réponse par commande) : { cle, montant }. */
export function lireApercu(reponses) {
  const l = Array.isArray(reponses) ? reponses : [];
  const montants = l.map((r) => {
    const m = r && r.data && typeof r.data === 'object' ? r.data.refund_amount : null;
    return m === null || m === undefined || m === '' ? NaN : Number(m);
  });
  if (!montants.length || montants.some((m) => !Number.isFinite(m) || m < 0)) return { cle: 'cancel.confirmNeutre', montant: null };
  const montant = montants.reduce((s, m) => s + m, 0);
  return { cle: montant > 0 ? 'cancel.confirmMontant' : 'cancel.confirmSans', montant };
}
