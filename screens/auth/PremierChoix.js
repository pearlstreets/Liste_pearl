import React from "react";
import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MARCHE, TAILLES, RAYON } from "../../components/ui/marche";
import { basSur } from "../../components/ui/zonesSures";
import { THEME } from "../../components/commun/theme";
import { creerStyles } from '../../components/ui/apparence';
import { Ionicons } from "../../components/ui/IoniconsSens";
import { TitreLangue } from "../../components/commun/SelecteurLangue";
import { CHOIX, noterPremierChoix } from "../../lib/premierChoix";
import { lienEnAttente, onLienOuvert } from "../../lib/liensUniversels";
import { partageEnAttente, onPartage } from "../../lib/partageEntrant";
import { noterEtape } from "../../services/ecransUsage";

// « Que voulez-vous faire ? » : trois grands choix et « Passer », une seule fois par appareil, après le choix de la
// langue (lib/premierChoix.js). Compte connecté, lien ou contenu partagé : l'écran laisse aussitôt la place.
// `onFini(onglet)` : onglet à ouvrir, ou null.
export default function PremierChoix({ connecte, onFini }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [inutile] = React.useState(() => !!connecte || lienEnAttente() || partageEnAttente());
  const fait = React.useRef(false);
  const finir = (choix) => {
    if (fait.current) return;
    fait.current = true;
    noterPremierChoix();
    if (choix) Promise.resolve(noterEtape(choix.etape)).catch(() => {});
    onFini(choix ? choix.onglet : null);
  };
  const finirRef = React.useRef(finir);
  finirRef.current = finir;
  React.useEffect(() => {
    if (inutile || connecte) { finirRef.current(null); return undefined; }
    const arrets = [onLienOuvert(() => finirRef.current(null)), onPartage(() => finirRef.current(null))];
    return () => arrets.forEach((a) => a());
  }, [inutile, connecte]);

  return (
    <View style={{ flex: 1, backgroundColor: THEME.bg }}>
      {inutile ? null : (
        <ScrollView contentContainerStyle={[s.contenu, { paddingTop: insets.top + 20, paddingBottom: basSur(insets, 16) }]}>
          <TitreLangue titre={t('premierChoix.titre')} />
          <View style={s.choix}>
            {CHOIX.map((c) => (
              <TouchableOpacity key={c.id} activeOpacity={0.8} onPress={() => finir(c)} style={s.carte} accessibilityRole="button">
                <View style={s.rond}>
                  <Ionicons name={c.icone} size={26} color={MARCHE.surAccent} />
                </View>
                <Text style={s.texte}>{t('premierChoix.' + c.id)}</Text>
                <Ionicons name="chevron-forward" size={20} color={THEME.muted} />
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity onPress={() => finir(null)} activeOpacity={0.7} style={s.passer} accessibilityRole="button">
            <Text style={s.passerTxt}>{t('premierChoix.passer')}</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </View>
  );
}

const s = creerStyles(() => ({
  contenu: { flexGrow: 1, width: '100%', maxWidth: 440 + 2 * TAILLES.marge, alignSelf: 'center', paddingHorizontal: TAILLES.marge },
  choix: { flexGrow: 1, justifyContent: 'center', paddingVertical: 16 },
  carte: { flexDirection: 'row', alignItems: 'center', minHeight: 96, marginBottom: 12, paddingHorizontal: 16, paddingVertical: 16, borderRadius: RAYON.carte, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card },
  rond: { width: 52, height: 52, borderRadius: 26, flexShrink: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: MARCHE.accent },
  texte: { flex: 1, marginHorizontal: 16, fontSize: 18, lineHeight: 24, fontWeight: '700', color: THEME.ink },
  passer: { minHeight: TAILLES.bouton, alignItems: 'center', justifyContent: 'center' },
  passerTxt: { fontSize: 15, fontWeight: '600', color: THEME.ink },
}));
