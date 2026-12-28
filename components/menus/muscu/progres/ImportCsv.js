// Import des séances depuis Strong ou Hevy : on colle le contenu du fichier CSV exporté par l'app, l'aperçu
// dit ce qui sera ajouté (séances nouvelles, déjà présentes, exercices non reconnus), puis chaque séance est
// écrite au journal une à une (une coupure en route garde celles déjà écrites, rien n'est perdu ni doublé).
// L'export CSV existant (Réglages) ne change pas.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../../ui/IoniconsSens';
import { Field } from '../../ui';
import { useMuscu } from '../MuscuContext';
import { A, Sheet, BlackButton } from '../kit';
import { analyserCsv, nouvellesSeances, tableNoms } from '../../../../lib/menus/muscuStatsCsv';
import { LOG_MAX } from '../../../../lib/menus/muscuTraining';
import { addMuscuSession } from '../../../../lib/menus/storage';
import { ETATS, ESPACE, RAYON } from '../../../ui/marche';
import { creerStyles } from '../../../ui/apparence';
import TexteEquilibre from '../../../ui/TexteEquilibre';

/**
 * Feuille d'import. Props : visible, onClose, onImporte(journal) facultatif, appelé avec le journal écrit après
 * l'import (le contexte Muscu l'a déjà repris : tous les volets le voient), journal = journal affiché (doublons cherchés dedans ; défaut : celui du
 * contexte).
 */
export default function ImportCsv({ visible, onClose, onImporte, journal }) {
  const ctx = useMuscu();
  const { t, exName, personneId, lecture, reloadLog } = ctx;
  const log = Array.isArray(journal) ? journal : ctx.log;
  const texte = useRef('');
  const champ = useRef(null);
  const [aTexte, setATexte] = useState(false);
  const [analyse, setAnalyse] = useState(null);
  const [calcul, setCalcul] = useState(false);
  const [avance, setAvance] = useState(null); // { fait, total, erreur, fini }
  const vivant = useRef(true);
  useEffect(
    () => () => {
      vivant.current = false;
    },
    []
  );

  const remettre = useCallback(() => {
    texte.current = '';
    setATexte(false);
    setAnalyse(null);
    setAvance(null);
    if (champ.current && champ.current.clear) champ.current.clear();
  }, []);

  const fermer = useCallback(() => {
    // Import en cours : il continue (chaque séance s'écrit seule) ; l'aperçu est remis à zéro à la fin.
    if (!avance || avance.fini || avance.erreur) remettre();
    onClose();
  }, [avance, remettre, onClose]);

  // Fichier sans unité : kg par défaut, « lb » relance l'aperçu.
  const analyser = useCallback(
    (livres) => {
      const enLivres = livres === true;
      if (!texte.current.trim() || calcul) return;
      setCalcul(true);
      // Laisse s'afficher l'indicateur avant le calcul (gros fichiers).
      setTimeout(() => {
        try {
          const r = analyserCsv(texte.current, { nomsConnus: tableNoms(exName), enLivres });
          const nouvelles = nouvellesSeances(log, r.seances);
          setAnalyse({ ...r, nouvelles, enLivres });
        } catch {
          setAnalyse({ format: null, erreur: 'format', seances: [], nouvelles: [], inconnus: [] });
        } finally {
          setCalcul(false);
        }
      }, 30);
    },
    [calcul, exName, log]
  );

  // Journal écrit : remis au contexte (tous les volets le voient aussitôt), puis signalé au parent.
  const publier = useCallback(
    (value) => {
      try {
        if (typeof reloadLog === 'function') reloadLog(value);
      } catch {
        // le journal est écrit : relu dès la prochaine lecture du contexte
      }
      if (onImporte) onImporte(value);
    },
    [reloadLog, onImporte]
  );

  const importer = useCallback(async () => {
    if (
      !analyse ||
      !analyse.nouvelles.length ||
      lecture ||
      (avance && !avance.fini && !avance.erreur)
    )
      return;
    const liste = analyse.nouvelles;
    let dernier = null;
    let fait = 0;
    setAvance({ fait: 0, total: liste.length });
    for (const seance of liste) {
      let r = null;
      try {
        r = await addMuscuSession(seance, personneId);
      } catch {
        r = null;
      }
      if (!r || !r.ok || !Array.isArray(r.value)) {
        if (vivant.current) setAvance({ fait, total: liste.length, erreur: true });
        if (dernier) publier(dernier);
        return;
      }
      dernier = r.value;
      fait++;
      if (vivant.current && (fait % 5 === 0 || fait === liste.length))
        setAvance({ fait, total: liste.length });
    }
    if (dernier) publier(dernier);
    if (vivant.current) setAvance({ fait, total: liste.length, fini: true });
  }, [analyse, lecture, avance, personneId, publier]);

  const enCours = !!avance && !avance.fini && !avance.erreur;
  const deja = analyse && analyse.seances ? analyse.seances.length - analyse.nouvelles.length : 0;
  const archivees =
    analyse && analyse.nouvelles
      ? Math.max(0, (log ? log.length : 0) + analyse.nouvelles.length - LOG_MAX)
      : 0;

  let pied = null;
  if (avance && avance.fini)
    pied = (
      <BlackButton label={t('muscu.pg_impFermer', 'Terminé')} onPress={fermer} style={s.bouton} />
    );
  else if (analyse && analyse.nouvelles && analyse.nouvelles.length)
    pied = (
      <BlackButton
        label={
          enCours
            ? t('muscu.pg_impEnCours', {
                fait: avance.fait,
                total: avance.total,
                defaultValue: 'Import… {{fait}} / {{total}}',
              })
            : t('muscu.pg_impBouton', {
                count: analyse.nouvelles.length,
                defaultValue: 'Importer {{count}} séances',
              })
        }
        icon={enCours ? undefined : 'download-outline'}
        onPress={importer}
        disabled={enCours || lecture}
        style={s.bouton}
      />
    );
  else
    pied = (
      <BlackButton
        label={t('muscu.pg_impAnalyser', 'Vérifier le fichier')}
        onPress={analyser}
        disabled={!aTexte || calcul || lecture}
        style={s.bouton}
      />
    );

  return (
    <Sheet
      visible={visible}
      onClose={fermer}
      title={t('muscu.pg_impTitre', 'Importer depuis Strong ou Hevy')}
      footer={<View style={s.pied}>{pied}</View>}
    >
      <View style={{ paddingBottom: ESPACE.m }}>
        <TexteEquilibre style={s.aide}>
          {t(
            'muscu.pg_impAide',
            'Dans Strong ou Hevy, exportez vos données en CSV (Réglages, Exporter), ouvrez le fichier, copiez tout son contenu et collez-le ici. Vos séances actuelles sont gardées, les doublons sont ignorés.'
          )}
        </TexteEquilibre>
        {avance && avance.fini ? null : (
          <Field
            ref={champ}
            multiline
            defaultValue=""
            editable={!enCours && !lecture}
            onChangeText={(v) => {
              texte.current = v;
              const ok = !!v.trim();
              if (ok !== aTexte) setATexte(ok);
              if (analyse) setAnalyse(null);
            }}
            placeholder={t('muscu.pg_impColler', 'Collez le contenu du fichier CSV ici')}
            autoCorrect={false}
            autoCapitalize="none"
            spellCheck={false}
            style={s.champ}
            textAlignVertical="top"
            accessibilityLabel={t('muscu.pg_impColler', 'Collez le contenu du fichier CSV ici')}
          />
        )}
        {calcul ? <ActivityIndicator color={A.greenText} style={{ marginTop: ESPACE.m }} /> : null}

        {analyse && analyse.erreur ? (
          <View style={[s.boite, { backgroundColor: ETATS.alerte.fond }]}>
            <Text style={[s.boiteTxt, { color: ETATS.alerte.texte }]}>
              {analyse.erreur === 'vide'
                ? t(
                    'muscu.pg_impVide',
                    'Aucune ligne trouvée. Collez tout le contenu du fichier, en-tête compris.'
                  )
                : t(
                    'muscu.pg_impFormat',
                    'Format non reconnu. Utilisez l’export CSV de Strong ou de Hevy.'
                  )}
            </Text>
          </View>
        ) : null}

        {analyse && !analyse.erreur ? (
          <View style={s.apercu} accessibilityLiveRegion="polite">
            <Text style={s.apTitre}>
              {t('muscu.pg_impDetecte', {
                app: analyse.format === 'hevy' ? 'Hevy' : 'Strong',
                defaultValue: 'Export {{app}} reconnu',
              })}
            </Text>
            <Ligne
              icone="add-circle-outline"
              txt={t('muscu.pg_impNouvelles', {
                count: analyse.nouvelles.length,
                defaultValue: '{{count}} nouvelles séances',
              })}
            />
            {deja > 0 ? (
              <Ligne
                icone="checkmark-done-outline"
                txt={t('muscu.pg_impDeja', {
                  count: deja,
                  defaultValue: '{{count}} déjà dans votre historique (ignorées)',
                })}
              />
            ) : null}
            {analyse.inconnus.length ? (
              <Ligne
                icone="help-circle-outline"
                txt={t('muscu.pg_impInconnus', {
                  count: analyse.inconnus.length,
                  liste: analyse.inconnus.slice(0, 5).join(', '),
                  defaultValue: '{{count}} exercices non reconnus, ignorés : {{liste}}',
                })}
              />
            ) : null}
            {archivees > 0 ? (
              <Ligne
                icone="archive-outline"
                txt={t('muscu.pg_impArchive', {
                  count: archivees,
                  defaultValue:
                    'Les {{count}} plus anciennes seront rangées dans l’archive (gardées).',
                })}
              />
            ) : null}
            {analyse.tronque ? (
              <Ligne
                icone="warning-outline"
                txt={t(
                  'muscu.pg_impTronque',
                  'Fichier trop grand : une partie des séances n’a pas été lue. Importez-le en plusieurs fois, en gardant la ligne d’en-tête.'
                )}
              />
            ) : null}
            {analyse.sansUnite && !avance ? (
              <View style={s.unites}>
                {[false, true].map((lb) => {
                  const actif = analyse.enLivres === lb;
                  return (
                    <TouchableOpacity
                      key={String(lb)}
                      onPress={() => (actif ? null : analyser(lb))}
                      accessibilityRole="button"
                      accessibilityState={{ selected: actif }}
                      style={[s.unite, actif && s.uniteActive]}
                    >
                      <Text style={s.uniteTxt}>{lb ? 'lb' : t('muscu.wk_col_kg')}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
            {!analyse.nouvelles.length ? (
              <TexteEquilibre style={s.rien}>
                {t('muscu.pg_impRien', 'Rien de nouveau à importer.')}
              </TexteEquilibre>
            ) : null}
          </View>
        ) : null}

        {avance && avance.erreur ? (
          <View style={[s.boite, { backgroundColor: ETATS.erreur.fond }]}>
            <Text style={[s.boiteTxt, { color: ETATS.erreur.texte }]}>
              {t('muscu.pg_impErreur', {
                count: avance.fait,
                defaultValue:
                  'Import interrompu : {{count}} séances écrites. Réessayez pour importer la suite.',
              })}
            </Text>
          </View>
        ) : null}
        {avance && avance.fini ? (
          <View style={[s.boite, { backgroundColor: ETATS.succes.fond }]}>
            <Text style={[s.boiteTxt, { color: ETATS.succes.texte }]}>
              {t('muscu.pg_impFini', {
                count: avance.fait,
                defaultValue: '{{count}} séances importées',
              })}
            </Text>
          </View>
        ) : null}
        {analyse && !enCours && !(avance && avance.fini) ? (
          <TouchableOpacity
            onPress={remettre}
            hitSlop={8}
            accessibilityRole="button"
            style={s.effacer}
          >
            <Text style={s.effacerTxt}>{t('muscu.pg_impEffacer', 'Effacer et recommencer')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </Sheet>
  );
}

function Ligne({ icone, txt }) {
  return (
    <View style={s.ligne}>
      <Ionicons
        name={icone}
        size={16}
        color={A.muted}
        style={{ marginEnd: ESPACE.s, marginTop: 2 }}
      />
      <Text style={s.ligneTxt}>{txt}</Text>
    </View>
  );
}

const s = creerStyles(() => ({
  aide: { fontSize: 13, lineHeight: 18, color: A.muted, marginBottom: ESPACE.m },
  champ: { minHeight: 120, maxHeight: 200, paddingTop: ESPACE.m, fontSize: 13 },
  pied: { paddingTop: ESPACE.s },
  bouton: { marginTop: 0 },
  boite: { borderRadius: RAYON.petit, padding: ESPACE.m, marginTop: ESPACE.m },
  boiteTxt: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  apercu: {
    marginTop: ESPACE.m,
    borderWidth: 1,
    borderColor: A.line,
    borderRadius: RAYON.petit,
    padding: ESPACE.m,
  },
  apTitre: { fontSize: 15, fontWeight: '700', color: A.ink, marginBottom: ESPACE.xs },
  ligne: { flexDirection: 'row', alignItems: 'flex-start', marginTop: ESPACE.xs },
  ligneTxt: { flex: 1, fontSize: 14, lineHeight: 19, color: A.ink },
  unites: { flexDirection: 'row', marginTop: ESPACE.s },
  unite: {
    borderWidth: 1,
    borderColor: A.line,
    borderRadius: RAYON.petit,
    paddingHorizontal: ESPACE.l,
    paddingVertical: ESPACE.s,
    marginEnd: ESPACE.s,
  },
  uniteActive: { borderColor: A.greenText, borderWidth: 2 },
  uniteTxt: { fontSize: 14, fontWeight: '700', color: A.ink },
  rien: { fontSize: 13, color: A.muted, marginTop: ESPACE.s },
  effacer: { alignSelf: 'center', marginTop: ESPACE.m, paddingVertical: ESPACE.xs },
  effacerTxt: { fontSize: 14, fontWeight: '600', color: A.muted, textDecorationLine: 'underline' },
}));
