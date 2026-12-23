// Feuille « Qui souhaitez-vous suivre ? » : une personne adulte du foyer (son prénom est demandé s'il manque),
// ou une nouvelle personne créée avec son prénom. Le prénom est obligatoire pour suivre une personne.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import useT from '../useT';
import { useMenus } from '../MenusContext';
import { C, Titre, Bouton, SERIF } from '../suivi/kit';
import { ajouterPersonneSuivie, loadMuscu } from '../../../lib/menus/storage';
import { cleanMember, memberWithMoi } from '../../../lib/menus/needs';
import { moiFromMuscu } from '../../../lib/menus/muscu';
import { nouvelIdMembre, prenomDe } from '../../../lib/menus/personnes';
import { choisirPersonne } from './usePersonnes';
import { MARCHE, RAYON, TAILLES } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { useGlisserPourFermer, ZoneFermer } from '../../ui/GlisserPourFermer';
import useKeyboardLift from '../useKeyboardLift';

export default function AjoutPersonne({ p, onClose }) {
  const t = useT();
  const { updateProfile } = useMenus();
  const insets = useSafeAreaInsets();
  // Android : recouvrement mesuré (0 si la fenêtre se redimensionne déjà), jamais de décalage doublé.
  const racine = useRef(null);
  const leveeClavier = useKeyboardLift(racine, Platform.OS === 'android');
  // Clavier ouvert : il couvre déjà la barre du bas, la feuille ne garde que sa marge intérieure.
  const [clavierOuvert, setClavierOuvert] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const ouvre = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setClavierOuvert(true)
    );
    const ferme = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setClavierOuvert(false)
    );
    return () => {
      ouvre.remove();
      ferme.remove();
    };
  }, []);
  // 'liste' : choix de la personne ; 'prenom' : saisie du prénom (membre sans prénom ou nouvelle personne).
  const [etape, setEtape] = useState('liste');
  const [cible, setCible] = useState(null); // membre sans prénom, ou null pour une nouvelle personne
  const [nom, setNom] = useState('');
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  // Toucher le haut de la feuille ou la glisser vers le bas la ferme (même geste partout).
  const glisser = useGlisserPourFermer(onClose);

  const suivre = useCallback(
    async (id) => {
      const r = await ajouterPersonneSuivie(id, { limite: p.limite });
      if (r && r.ok) {
        p.recharger();
        choisirPersonne(id);
        onClose();
        return;
      }
      setErreur(
        t(
          r && r.raison === 'limite'
            ? 'personnes.erreurLimite'
            : r && r.raison === 'prenom'
              ? 'personnes.prenomRequis'
              : 'personnes.erreurAjout'
        )
      );
    },
    [p, onClose, t]
  );

  const choisir = (membre) => {
    setErreur('');
    if (prenomDe(membre)) {
      setOccupe(true);
      suivre(membre.id).finally(() => setOccupe(false));
      return;
    }
    setCible(membre);
    setNom('');
    setEtape('prenom');
  };
  const nouvelle = () => {
    setErreur('');
    setCible(null);
    setNom('');
    setEtape('prenom');
  };

  const valider = async () => {
    const prenom = nom.trim();
    if (!prenom) {
      setErreur(t('personnes.prenomRequis'));
      return;
    }
    setOccupe(true);
    setErreur('');
    try {
      const liste = p.members;
      let id;
      let suite;
      if (cible) {
        id = cible.id;
        suite = liste.map((x) => (x.id === cible.id ? { ...x, name: prenom } : x));
      } else {
        id = nouvelIdMembre();
        let base = liste;
        // Sans personne principale dans le foyer, « Moi » y est créé d'abord (avec sa fiche Muscu) : la nouvelle
        // personne ne prend pas la place de la personne principale.
        if (!p.etat.principal) {
          let fiche = null;
          try {
            fiche = await loadMuscu();
          } catch {
            fiche = null;
          }
          const moi = memberWithMoi(
            cleanMember({ id: nouvelIdMembre(), name: '', child: false }),
            fiche ? moiFromMuscu(fiche) : null
          );
          base = [moi, ...liste];
        }
        suite = [...base, cleanMember({ id, name: prenom, child: false })];
      }
      await updateProfile({ members: suite });
      await suivre(id);
    } catch {
      setErreur(t('personnes.erreurAjout'));
    } finally {
      setOccupe(false);
    }
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* Fenêtre sous la barre d'état (statusBarTranslucent) : la feuille ne monte jamais sous l'heure ou l'encoche. */}
      <View ref={racine} style={{ flex: 1, paddingBottom: leveeClavier }}>
        <KeyboardAvoidingView
          sansEchelle
          style={[s.fond, { paddingTop: insets.top + 8 }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TouchableOpacity
            style={s.voile}
            activeOpacity={1}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('personnes.annuler')}
          />
          <Animated.View
            style={[
              s.feuille,
              { paddingBottom: clavierOuvert ? 20 : Math.max(insets.bottom, 12) + 20 },
              glisser.style,
            ]}
          >
            <ZoneFermer glisser={glisser} label={t('personnes.annuler')} style={s.zoneFermer} />
            {etape === 'liste' ? (
              <>
                <Titre>{t('personnes.ajouterTitre')}</Titre>
                <TexteEquilibre style={s.aide}>{t('personnes.ajouterAide')}</TexteEquilibre>
                <ScrollView style={s.liste} keyboardShouldPersistTaps="handled">
                  {p.candidats.map((x) => (
                    <TouchableOpacity
                      key={x.id}
                      style={s.ligne}
                      onPress={() => choisir(x)}
                      disabled={occupe}
                      accessibilityRole="button"
                    >
                      <Text style={s.ligneNom} numberOfLines={1}>
                        {prenomDe(x) || t('personnes.sansPrenom')}
                      </Text>
                      <Ionicons name="chevron-forward" size={18} color={C.muted} />
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={s.ligne}
                    onPress={nouvelle}
                    disabled={occupe}
                    accessibilityRole="button"
                  >
                    <Ionicons name="add" size={20} color={C.ink} style={{ marginRight: 8 }} />
                    <Text style={[s.ligneNom, { marginLeft: 0 }]} numberOfLines={1}>
                      {t('personnes.nouvelle')}
                    </Text>
                  </TouchableOpacity>
                </ScrollView>
              </>
            ) : (
              <>
                <Titre>{t('personnes.prenomTitre')}</Titre>
                <TexteEquilibre style={s.aide}>{t('personnes.prenomAide')}</TexteEquilibre>
                <TextInput
                  value={nom}
                  onChangeText={(v) => {
                    setNom(v);
                    setErreur('');
                  }}
                  placeholder={t('personnes.prenom')}
                  placeholderTextColor={C.faint}
                  style={s.champ}
                  autoFocus
                  maxLength={40}
                  returnKeyType="done"
                  onSubmitEditing={valider}
                  accessibilityLabel={t('personnes.prenom')}
                />
                <Bouton
                  label={t('personnes.valider')}
                  onPress={valider}
                  disabled={occupe}
                  style={{ marginTop: 16 }}
                />
                <Bouton
                  blanc
                  label={t('personnes.retour')}
                  onPress={() => {
                    setErreur('');
                    setEtape('liste');
                  }}
                  disabled={occupe}
                  style={{ marginTop: 12 }}
                />
              </>
            )}
            {erreur ? (
              <TexteEquilibre style={s.erreur} accessibilityRole="alert">
                {erreur}
              </TexteEquilibre>
            ) : null}
            {etape === 'liste' ? (
              <Bouton
                blanc
                label={t('personnes.annuler')}
                onPress={onClose}
                style={{ marginTop: 12 }}
              />
            ) : null}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const s = creerStyles(() => ({
  fond: { flex: 1, justifyContent: 'flex-end' },
  voile: { ...StyleSheet.absoluteFillObject, backgroundColor: MARCHE.voile },
  feuille: {
    backgroundColor: C.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 24,
    maxHeight: '85%',
  },
  zoneFermer: { marginTop: -24, marginBottom: 0, marginHorizontal: -20 },
  aide: { fontSize: 14, color: C.muted, lineHeight: 20, marginBottom: 8 },
  liste: { flexGrow: 0, marginTop: 8 },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  ligneNom: { flex: 1, fontSize: 16, color: C.ink },
  champ: {
    fontWeight: '700',
    fontSize: 18,
    color: C.ink,
    borderWidth: 1,
    borderColor: C.borderInput,
    borderRadius: RAYON.champ,
    paddingHorizontal: 16,
    minHeight: TAILLES.champ,
    marginTop: 8,
  },
  erreur: { fontSize: 13.5, color: MARCHE.danger, marginTop: 12, lineHeight: 19 },
}));
