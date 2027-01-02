// Série de jours : les 7 derniers jours et ce qui a compté, puis « Ma semaine en bref » (vrais nombres seulement,
// lignes à zéro absentes) et son partage en texte. Ouverte depuis la flamme de l'en-tête de Ma Liste.
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Share } from 'react-native';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { MARCHE, TYPO } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import { lstyles } from '../../components/commun/lstyles';
import { creerStyles } from '../../components/ui/apparence';
import { noterEtape } from '../../services/ecransUsage';
import { TeteFeuille } from './FeuilleListes';

export const LIEN_BILAN = 'https://pearlstreets.com/liste';
const ACTIONS = [
  { id: 'courses', icone: 'cart-outline' },
  { id: 'cuisine', icone: 'restaurant-outline' },
  { id: 'sport', icone: 'barbell-outline' },
];

const nomJour = (date, langue, format) => {
  const [a, m, j] = date.split('-').map(Number);
  try {
    return new Date(a, m - 1, j, 12).toLocaleDateString(langue, { weekday: format });
  } catch {
    return String(j);
  }
};

/** Lignes du bilan qui ont un vrai nombre : [{ id, icone, texte }]. */
export const lignesBilan = (bilan, t) =>
  ACTIONS.filter((x) => bilan && bilan[x.id] > 0).map((x) => ({ ...x, texte: t('bilanSemaine.' + x.id, { count: bilan[x.id] }) }));

/** Texte partagé : titre, lignes, lien. */
export const texteBilan = (bilan, t) =>
  [t(bilan.passee ? 'bilanSemaine.partagePassee' : 'bilanSemaine.partage'), ...lignesBilan(bilan, t).map((l) => l.texte), '', LIEN_BILAN].join('\n');

/** Ouvre le partage ; l'étape n'est notée que si le partage a eu lieu. Ne lève jamais. */
export async function partagerBilan(bilan, t) {
  try {
    const r = await Share.share({ message: texteBilan(bilan, t) });
    if (!r || r.action !== Share.sharedAction) return false;
    await noterEtape('partage_bilan');
    return true;
  } catch {
    return false;
  }
}

export default function FeuilleSerie({ t, langue, resume, onFermer }) {
  const enCours = React.useRef(false);
  if (!resume) return null;
  const { serie, jours, bilan } = resume;
  const lignes = lignesBilan(bilan, t);
  const partager = async () => {
    if (enCours.current) return;
    enCours.current = true;
    await partagerBilan(bilan, t);
    enCours.current = false;
  };
  return (
    <View style={[lstyles.modalBox, { flexShrink: 1 }]}>
      <TeteFeuille t={t} titre={serie >= 2 ? t('serieJours.titre', { count: serie }) : t('serieJours.septJours')} onFermer={onFermer} />
      <ScrollView style={{ flexShrink: 1 }}>
        <View style={s.semaine}>
          {jours.map((j) => {
            const faits = ACTIONS.filter((x) => j[x.id] > 0);
            return (
              <View key={j.date} style={s.jour} accessible
                accessibilityLabel={[nomJour(j.date, langue, 'long'), ...faits.map((x) => t('serieJours.' + x.id))].join(', ')}>
                <Text style={[s.nomJour, j.aujourdhui && s.nomAujourdhui]} numberOfLines={1}>{nomJour(j.date, langue, 'narrow')}</Text>
                <View style={[s.rond, faits.length > 0 && s.rondFait]}>
                  {faits.length > 0 ? <Ionicons name="checkmark" size={18} color={MARCHE.surAccent} /> : null}
                </View>
                {faits.map((x) => <Ionicons key={x.id} name={x.icone} size={16} color={THEME.ink} style={{ marginTop: 6 }} />)}
              </View>
            );
          })}
        </View>
        <View style={s.legende}>
          {ACTIONS.map((x) => (
            <View key={x.id} style={s.legendeLigne}>
              <Ionicons name={x.icone} size={16} color={THEME.ink} />
              <Text style={s.legendeTxt}>{t('serieJours.' + x.id)}</Text>
            </View>
          ))}
        </View>
        <Text style={s.aide}>{t('serieJours.aide')}</Text>
        {lignes.length > 0 ? (
          <View style={s.bilan}>
            <Text style={s.bilanTitre} accessibilityRole="header">{t('bilanSemaine.titre')}</Text>
            <Text style={s.aide}>{t(bilan.passee ? 'bilanSemaine.passee' : 'bilanSemaine.enCours')}</Text>
            {lignes.map((l) => (
              <View key={l.id} style={s.bilanLigne}>
                <Ionicons name={l.icone} size={20} color={THEME.ink} />
                <Text style={s.bilanTxt}>{l.texte}</Text>
              </View>
            ))}
            <TouchableOpacity onPress={partager} activeOpacity={0.85} style={[lstyles.cta, { marginTop: 16 }]} accessibilityRole="button">
              <Ionicons name="share-outline" size={18} color={MARCHE.surAccent} />
              <Text style={lstyles.ctaTxt} numberOfLines={1}>{t('bilanSemaine.partager')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const s = creerStyles(() => ({
  semaine: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 4 },
  jour: { flex: 1, alignItems: 'center' },
  nomJour: { ...TYPO.detail, color: THEME.muted, marginBottom: 6 },
  nomAujourdhui: { color: THEME.ink, fontWeight: '800' },
  rond: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center' },
  rondFait: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  legende: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 },
  legendeLigne: { flexDirection: 'row', alignItems: 'center', marginEnd: 16, marginBottom: 6 },
  legendeTxt: { ...TYPO.detail, color: THEME.ink, marginStart: 6 },
  aide: { ...TYPO.detail, color: THEME.muted, marginTop: 4 },
  bilan: { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: THEME.border },
  bilanTitre: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: THEME.ink },
  bilanLigne: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  bilanTxt: { ...TYPO.corpsGras, color: THEME.ink, marginStart: 12, flex: 1 },
}));
