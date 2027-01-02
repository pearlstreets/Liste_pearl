// Petit chat d'aide ouvert par « Commencer un chat » du récapitulatif.
// Branché sur le support Pearl Streets : la première question ouvre un ticket
// client, puis le salon du ticket (WebSocket) où le bot du support répond et
// où l'équipe peut prendre le relais. Sans compte connecté ou si le service
// ne répond pas : l'e-mail du support reste proposé.
import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Linking,
  StyleSheet,
  Animated,
  AppState,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ZoneFermer } from '../../../components/ui/GlisserPourFermer';
import { usePoigneePage } from '../orders/PoigneePage';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE, SERIF, TAILLES, RAYON, TYPO } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { SUPPORT_EMAIL } from '../../../services/config';
import {
  ticketEnCours,
  oublierTicket,
  garderTicket,
  ouvrirTicket,
  jetonAcces,
  ouvrirSalon,
} from '../../../services/supportChat';
import { lireTrame, fusionnerMessages } from '../../../lib/chatAide';
import { creerStyles } from '../../../components/ui/apparence';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';

const ATTENTE_MAX_MS = 90 * 1000;
// Le serveur ne notifie pas une réponse lue ici : présence redite avant ses 45 s de validité.
const PRESENCE_MS = 20 * 1000;

// sujet : celui du ticket ouvert par la première question (par défaut, une question sur la commande).
// ticket : { id } d'une réponse de l'assistance touchée (nouvel objet à chaque toucher) ; refusé par le serveur
// (autre compte, ticket fermé) : le ticket de l'appareil, sinon une nouvelle question.
export default function ChatAide({ onFermer, t, sujet, ticket }) {
  const insets = useSafeAreaInsets();
  // Poignée en haut : la toucher ou glisser la page vers le bas ferme le chat (comme la croix).
  const haut = usePoigneePage(onFermer, 8, true);
  const [statut, setStatut] = React.useState('init'); // init | pret | nonConnecte | erreur
  const [messages, setMessages] = React.useState([]);
  const [texte, setTexte] = React.useState('');
  const [envoi, setEnvoi] = React.useState(false);
  const [attenteReponse, setAttenteReponse] = React.useState(false);
  const wsRef = React.useRef(null);
  const fileRef = React.useRef([]); // trames à envoyer dès l'ouverture du salon
  const ticketRef = React.useRef(null);
  const jetonRef = React.useRef(null);
  const listeRef = React.useRef(null);
  const vivantRef = React.useRef(true);

  const direPresence = (ici) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== 1) return;
    try {
      ws.send(JSON.stringify({ type: 'presence', state: ici ? 'here' : 'away' }));
    } catch (_) {}
  };

  const fermerSalon = () => {
    direPresence(false);
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      try {
        ws.close();
      } catch (_) {}
    }
  };

  // recu : ticketId vient d'une notification, pas de l'appareil.
  const connecter = React.useCallback((ticketId, recu) => {
    fermerSalon();
    let ouvert = false;
    const ws = ouvrirSalon(ticketId, jetonRef.current);
    wsRef.current = ws;
    ws.onopen = () => {
      ouvert = true;
      if (recu) garderTicket(ticketId);
      const file = fileRef.current;
      fileRef.current = [];
      file.forEach((f) => {
        try {
          ws.send(f);
        } catch (_) {
          fileRef.current.push(f);
        }
      });
      if (AppState.currentState !== 'background') direPresence(true);
    };
    ws.onmessage = (e) => {
      if (!vivantRef.current) return;
      const trame = lireTrame(e && e.data);
      if (!trame) return;
      if (trame.historique) setMessages((m) => fusionnerMessages(m, trame.historique));
      if (trame.message) {
        setMessages((m) => fusionnerMessages(m, [trame.message]));
        if (!trame.message.moi) setAttenteReponse(false);
      }
    };
    ws.onclose = () => {
      if (wsRef.current !== ws || !vivantRef.current) return;
      wsRef.current = null;
      // Salon refusé avant ouverture (ticket fermé ou inconnu) : la prochaine
      // question ouvrira un nouveau ticket.
      if (!ouvert && recu) {
        ticketRef.current = null;
        ticketEnCours().then((id) => {
          if (!id || id === ticketId || !vivantRef.current || wsRef.current || ticketRef.current) return;
          ticketRef.current = id;
          connecter(id, true);
        });
      } else if (!ouvert) {
        ticketRef.current = null;
        oublierTicket();
      }
      setAttenteReponse(false);
    };
    ws.onerror = () => {};
  }, []);

  React.useEffect(() => {
    vivantRef.current = true;
    let actif = true;
    (async () => {
      const jeton = await jetonAcces().catch(() => null);
      if (!actif) return;
      if (!jeton) {
        setStatut('nonConnecte');
        return;
      }
      jetonRef.current = jeton;
      const garde = await ticketEnCours();
      if (!actif) return;
      const id = (ticket && ticket.id) || garde;
      if (id) {
        // Chat déjà ouvert sur un autre ticket : ses messages ne se mêlent pas à ceux-ci.
        if (ticketRef.current && ticketRef.current !== id) setMessages([]);
        ticketRef.current = id;
        connecter(id, id !== garde);
      }
      setStatut('pret');
    })();
    return () => {
      actif = false;
      vivantRef.current = false;
      fermerSalon();
    };
  }, [connecter, ticket]);

  React.useEffect(() => {
    const minuteur = setInterval(() => {
      if (AppState.currentState !== 'background') direPresence(true);
    }, PRESENCE_MS);
    const sub = AppState.addEventListener('change', (etat) => {
      if (etat !== 'inactive') direPresence(etat === 'active');
    });
    return () => {
      clearInterval(minuteur);
      if (sub && sub.remove) sub.remove();
    };
  }, []);

  React.useEffect(() => {
    if (!attenteReponse) return undefined;
    const minuteur = setTimeout(() => setAttenteReponse(false), ATTENTE_MAX_MS);
    return () => clearTimeout(minuteur);
  }, [attenteReponse]);

  const envoyer = async () => {
    const msg = texte.trim();
    if (!msg || envoi) return;
    setEnvoi(true);
    const tempId = `pl-${Date.now()}`;
    try {
      if (!ticketRef.current) {
        // Première question : elle ouvre le ticket, le bot y répond à l'ouverture du salon.
        const id = await ouvrirTicket(sujet || t('commande.chatSujet'), msg);
        if (!vivantRef.current) return;
        ticketRef.current = id;
        setMessages((m) =>
          fusionnerMessages(m, [
            {
              id: 'q:' + tempId,
              tempId,
              texte: msg,
              moi: true,
              bot: false,
              date: new Date().toISOString(),
            },
          ])
        );
        connecter(id);
      } else {
        const trame = JSON.stringify({ message: msg, tempId });
        setMessages((m) =>
          fusionnerMessages(m, [
            {
              id: null,
              tempId,
              texte: msg,
              moi: true,
              bot: false,
              enAttente: true,
              date: new Date().toISOString(),
            },
          ])
        );
        const ws = wsRef.current;
        if (ws && ws.readyState === 1) ws.send(trame);
        else {
          fileRef.current.push(trame);
          if (!ws) connecter(ticketRef.current);
        }
      }
      setTexte('');
      setAttenteReponse(true);
    } catch (_) {
      if (vivantRef.current) setStatut('erreur');
    } finally {
      if (vivantRef.current) setEnvoi(false);
    }
  };

  const ecrire = () => Linking.openURL('mailto:' + SUPPORT_EMAIL).catch(() => {});

  const bulle = ({ item }) => (
    <View
      style={[st.bulle, item.moi ? st.bulleMoi : st.bulleEux, item.enAttente && { opacity: 0.6 }]}
    >
      {!item.moi ? (
        <Text style={st.auteur}>
          {item.bot ? t('commande.chatAssistant') : t('commande.chatEquipe')}
        </Text>
      ) : null}
      <Text style={[st.bulleTxt, item.moi && { color: MARCHE.blanc }]}>{item.texte}</Text>
    </View>
  );

  return (
    <Animated.View style={[{ flex: 1 }, haut.glisser.style]}>
    {/* Fenêtre (Modal) : zone sûre lue au fournisseur de l'app, jamais 0 sous l'encoche. */}
    <View style={[st.ecran, { paddingTop: insets.top }]}>
      <ZoneFermer glisser={haut.glisser} label={t('profile.close', 'Fermer')} style={haut.zoneStyle} />
      <View style={[st.entete, { paddingTop: haut.paddingTopEntete }]}>
        <TouchableOpacity
          onPress={onFermer}
          style={st.rond}
          accessibilityRole="button"
          accessibilityLabel={t('profile.close', 'Fermer')}
        >
          <Ionicons name="close" size={20} color={THEME.ink} />
        </TouchableOpacity>
        <Text style={st.titre} numberOfLines={1}>
          {t('commande.chatTitre')}
        </Text>
        <View style={{ width: TAILLES.icone }} />
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {statut === 'init' ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={THEME.ink} />
        ) : null}
        {statut === 'nonConnecte' || statut === 'erreur' ? (
          <View style={st.info}>
            <Ionicons
              name={statut === 'erreur' ? 'cloud-offline-outline' : 'person-circle-outline'}
              size={28}
              color={THEME.ink}
            />
            <TexteEquilibre style={st.infoTxt}>
              {statut === 'erreur' ? t('commande.chatErreur') : t('commande.chatConnexion')}
            </TexteEquilibre>
            <TouchableOpacity
              onPress={ecrire}
              activeOpacity={0.9}
              style={[st.btnBlanc, { marginTop: 16 }]}
              accessibilityRole="link"
            >
              <Text style={st.btnBlancTxt} numberOfLines={1}>{t('commande.nousEcrire')}</Text>
            </TouchableOpacity>
            {statut === 'erreur' ? (
              <TouchableOpacity
                onPress={() => setStatut('pret')}
                style={{ marginTop: 12 }}
                accessibilityRole="button"
              >
                <Text style={st.lien}>{t('rayons.reessayer')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
        {statut === 'pret' ? (
          <>
            <FlatList
              ref={listeRef}
              data={messages}
              keyExtractor={(m, i) => m.id || m.tempId || String(i)}
              renderItem={bulle}
              contentContainerStyle={{ padding: TAILLES.marge, paddingBottom: 12 }}
              onContentSizeChange={() =>
                listeRef.current && listeRef.current.scrollToEnd({ animated: false })
              }
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                <View style={[st.bulle, st.bulleEux]}>
                  <Text style={st.auteur}>{t('commande.chatAssistant')}</Text>
                  <TexteEquilibre style={st.bulleTxt}>{t('commande.chatBienvenue')}</TexteEquilibre>
                </View>
              }
              ListFooterComponent={
                attenteReponse ? <TexteEquilibre style={st.attente}>{t('commande.chatAttente')}</TexteEquilibre> : null
              }
            />
            <View style={[st.pied, { paddingBottom: Math.max(insets.bottom, 10) }]}>
              <TextInput
                value={texte}
                onChangeText={setTexte}
                placeholder={t('commande.chatPlaceholder')}
                placeholderTextColor={THEME.faint}
                style={st.champ}
                multiline
                maxLength={2000}
                accessibilityLabel={t('commande.chatPlaceholder')}
              />
              <TouchableOpacity
                onPress={envoyer}
                disabled={!texte.trim() || envoi}
                activeOpacity={0.9}
                style={[st.envoyer, (!texte.trim() || envoi) && { opacity: 0.45 }]}
                accessibilityRole="button"
                accessibilityLabel={t('commande.chatEnvoyer')}
              >
                {envoi ? (
                  <ActivityIndicator color={MARCHE.blanc} size="small" />
                ) : (
                  <Ionicons name="send" size={18} color={MARCHE.blanc} />
                )}
              </TouchableOpacity>
            </View>
          </>
        ) : null}
      </KeyboardAvoidingView>
    </View>
    </Animated.View>
  );
}

const st = creerStyles(() => ({
  ecran: { flex: 1, backgroundColor: THEME.bg },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.border,
  },
  rond: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    borderRadius: TAILLES.icone / 2,
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titre: { flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 20, color: THEME.ink },
  bulle: {
    maxWidth: '84%',
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginTop: 8,
  },
  bulleMoi: { alignSelf: 'flex-end', backgroundColor: MARCHE.noir, borderBottomRightRadius: 6 },
  bulleEux: {
    alignSelf: 'flex-start',
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
    borderBottomLeftRadius: 6,
  },
  auteur: { fontSize: 11.5, fontWeight: '700', color: THEME.terraDark, marginBottom: 3 },
  bulleTxt: { fontSize: 14.5, color: THEME.ink, lineHeight: 20 },
  attente: { fontSize: 12.5, color: THEME.muted, marginTop: 8, fontStyle: 'italic' },
  pied: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: THEME.border,
    backgroundColor: THEME.card,
  },
  champ: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: RAYON.champ,
    borderWidth: 1,
    borderColor: THEME.borderInput,
    backgroundColor: MARCHE.second,
    paddingHorizontal: 12,
    paddingTop: 11,
    paddingBottom: 11,
    fontSize: 15,
    color: THEME.ink,
  },
  envoyer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: MARCHE.noir,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  info: { alignItems: 'center', paddingHorizontal: 32, marginTop: 40 },
  infoTxt: { fontSize: 14.5, color: THEME.ink, textAlign: 'center', marginTop: 12, lineHeight: 21 },
  btnBlanc: {
    height: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    backgroundColor: MARCHE.second,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnBlancTxt: { ...TYPO.boutonPetit, color: THEME.ink },
  lien: { fontSize: 14, fontWeight: '700', color: THEME.terraDark },
}));
