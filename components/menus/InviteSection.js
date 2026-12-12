// Réglages : « Inviter des amis », code de parrainage Pearl Streets du compte et partage. Absent sans compte.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { T, SERIF, RAYON } from './theme';
import { SectionTitle, PrimaryButton } from './ui';
import ShareLink from './ShareLink';
import useT from './useT';
import { fetchReferral, hasAccount } from '../../services/partageMenus';
import { creerStyles } from '../ui/apparence';

export default function InviteSection() {
  const t = useT();
  const [state, setState] = useState({ account: false, ref: null, done: false });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let vivant = true;
    (async () => {
      const account = await hasAccount();
      const ref = account ? await fetchReferral() : null;
      if (vivant) setState({ account, ref, done: true });
    })();
    return () => {
      vivant = false;
    };
  }, []);
  const obtain = useCallback(async () => {
    setBusy(true);
    const ref = await fetchReferral({ create: true });
    setBusy(false);
    if (ref) setState((st) => ({ ...st, ref }));
  }, []);
  if (!state.done || !state.account) return null;
  const { ref } = state;
  return (
    <>
      <SectionTitle title={t('viral.inviteTitle')} hint={t('viral.inviteHint')} />
      <View style={s.card}>
        {ref ? (
          <>
            <Text style={s.label} accessibilityRole="text">{t('viral.inviteCode')}</Text>
            <Text style={s.code} selectable>
              {ref.code}
            </Text>
            <ShareLink
              label={t('viral.inviteShare')}
              message={t('viral.inviteMsg', { code: ref.code, link: ref.link })}
              style={{ marginTop: 12 }}
            />
          </>
        ) : (
          <PrimaryButton
            soft
            icon="gift-outline"
            label={t('viral.inviteGet')}
            loading={busy}
            onPress={obtain}
          />
        )}
      </View>
    </>
  );
}

const s = creerStyles(() => ({
  card: {
    marginTop: 12,
    padding: 16,
    borderRadius: RAYON.carte,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: T.border,
    backgroundColor: T.card,
    alignItems: 'center',
  },
  label: { fontSize: 13, color: T.muted },
  code: { fontWeight: '700', fontSize: 26, letterSpacing: 2, color: T.ink, marginTop: 4 },
}));
