import {
  urlSalon,
  ticketCree,
  messageAffiche,
  lireTrame,
  fusionnerMessages,
} from '../lib/chatAide';

describe('chat d aide', () => {
  test('urlSalon : même hôte que l API, en wss', () => {
    expect(urlSalon('https://api.pearlstreets.com/api/v1', 'TCKT-12')).toBe(
      'wss://api.pearlstreets.com/ws/groupchat/ticket/TCKT-12/'
    );
    expect(urlSalon('http://localhost:8000/api/v1/', 'A')).toBe(
      'ws://localhost:8000/ws/groupchat/ticket/A/'
    );
  });

  test('ticketCree lit le ticket_id', () => {
    expect(ticketCree({ status: true, data: { ticket_id: 'TCKT-9' } })).toBe('TCKT-9');
    expect(ticketCree({ status: false, message: 'subject is required.' })).toBeNull();
    expect(ticketCree(null)).toBeNull();
  });

  test('messageAffiche : client, bot, équipe', () => {
    expect(messageAffiche({ id: 1, message: 'Bonjour', sender_type: 'user' })).toMatchObject({
      id: '1',
      moi: true,
      bot: false,
    });
    expect(
      messageAffiche({ id: 2, message: 'Réponse', sender_type: 'bot', is_bot_message: true })
    ).toMatchObject({ moi: false, bot: true });
    expect(messageAffiche({ id: 3, message: 'Équipe', sender_type: 'admin' })).toMatchObject({
      moi: false,
      bot: false,
    });
    expect(messageAffiche({ id: 4, message: '  ' })).toBeNull();
  });

  test('lireTrame : historique remis dans l ordre, message seul, trame illisible', () => {
    const h = lireTrame(
      JSON.stringify({
        chat_id: 1,
        chat_history: {
          results: [
            { id: 2, message: 'deux', sender_type: 'bot', is_bot_message: true },
            { id: 1, message: 'un', sender_type: 'user' },
          ],
        },
      })
    );
    expect(h.historique.map((m) => m.texte)).toEqual(['un', 'deux']);
    expect(
      lireTrame(JSON.stringify({ id: 5, message: 'ok', sender_type: 'user', tempId: 't1' })).message
    ).toMatchObject({ id: '5', tempId: 't1' });
    expect(lireTrame('pas du json')).toBeNull();
    expect(lireTrame(JSON.stringify({ type: 'refus' }))).toBeNull();
  });

  test('fusionnerMessages remplace le message en attente par celui du serveur', () => {
    const attente = [{ id: null, tempId: 't1', texte: 'Bonjour', moi: true, enAttente: true }];
    const res = fusionnerMessages(attente, [
      { id: '9', tempId: 't1', texte: 'Bonjour', moi: true },
    ]);
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ id: '9', enAttente: false });
    expect(
      fusionnerMessages(res, [
        { id: '9', texte: 'Bonjour' },
        { id: '10', texte: 'Suite' },
      ])
    ).toHaveLength(2);
  });
});
