// Chat d'aide du récapitulatif : fonctions pures autour du salon de ticket
// support Pearl Streets (POST /users/support-tickets/create/ puis
// ws/groupchat/ticket/<ticket_id>/, où le bot du support répond).
// Testées dans __tests__/chat-aide.test.js.

// Adresse du salon : même hôte que l'API, en ws(s).
export function urlSalon(apiUrl, ticketId) {
  const base = String(apiUrl || '')
    .replace(/\/api\/v1\/?$/, '')
    .replace(/\/$/, '')
    .replace(/^http/i, 'ws');
  return `${base}/ws/groupchat/ticket/${encodeURIComponent(String(ticketId || ''))}/`;
}

// Identifiant du ticket dans la réponse de création, ou null.
export function ticketCree(res) {
  const d = res && typeof res === 'object' ? res.data || res : null;
  const id = d && (d.ticket_id || d.ticketId);
  return id ? String(id) : null;
}

// Message du salon rendu à l'écran : { id, texte, moi, bot, date }.
// « moi » = message du client (les réponses de l'équipe et du bot ne le sont pas).
export function messageAffiche(m) {
  if (!m || typeof m !== 'object') return null;
  const texte = String(m.message || m.content || '').trim();
  if (!texte) return null;
  const type = String(m.sender_type || '').toLowerCase();
  const bot = !!m.is_bot_message || type === 'bot';
  return {
    id: m.id != null ? String(m.id) : m.tempId ? 'tmp:' + m.tempId : null,
    tempId: m.tempId || null,
    texte,
    moi: !bot && (type === 'user' || type === 'users'),
    bot,
    date: m.created_at || '',
  };
}

// Trame reçue du salon : { historique: [...] } (à l'ouverture, du plus récent
// au plus ancien côté serveur) ou { message }. null si rien d'affichable.
export function lireTrame(texte) {
  let data;
  try {
    data = typeof texte === 'string' ? JSON.parse(texte) : texte;
  } catch (_) {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  if (data.chat_history) {
    const res = Array.isArray(data.chat_history.results) ? data.chat_history.results : [];
    return { historique: res.map(messageAffiche).filter(Boolean).reverse() };
  }
  const m = messageAffiche(data);
  return m ? { message: m } : null;
}

// Ajoute des messages sans doublon (même id, ou message en attente dont le
// serveur renvoie le tempId), dans l'ordre d'arrivée.
export function fusionnerMessages(liste, nouveaux) {
  const out = Array.isArray(liste) ? [...liste] : [];
  (Array.isArray(nouveaux) ? nouveaux : []).forEach((m) => {
    if (!m) return;
    const i = out.findIndex((x) => (m.id && x.id === m.id) || (m.tempId && x.tempId === m.tempId));
    if (i >= 0) out[i] = { ...out[i], ...m, enAttente: false };
    else out.push(m);
  });
  return out;
}
