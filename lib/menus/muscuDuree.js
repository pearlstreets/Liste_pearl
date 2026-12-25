// Durées des exercices en secondes (gainage, yoga, course, vélo, corde...) : limite, pas des boutons − / +,
// étape suivante et textes. Une tenue courte se lit en secondes, une longue durée en minutes.

/** À partir de cette durée (secondes), on parle en minutes. */
export const DUREE_LONGUE = 120;
/** Limite d'une série tenue, et d'une série de cardio (3 h : sortie longue, randonnée). */
export const SEC_MAX = 600;
export const SEC_MAX_CARDIO = 10800;

export const dureeLongue = (sec) => Number(sec) >= DUREE_LONGUE;
export const secMax = (ex) => (ex && ex.muscle === 'cardio' ? SEC_MAX_CARDIO : SEC_MAX);

/** Pas des boutons − / + : 5 s, puis 30 s à partir de 2 min, 1 min à partir de 5 min, 5 min à partir de 1 h. */
export function pasDuree(sec, dir = 1) {
  const v = (Number(sec) || 0) - (dir < 0 ? 1 : 0);
  if (v >= 3600) return 300;
  if (v >= 300) return 60;
  return v >= DUREE_LONGUE ? 30 : 5;
}

/** Progression d'une séance à l'autre : 5 s ; 15 s à partir de 2 min, 1 min à partir de 10 min. */
export function progresDuree(sec) {
  const v = Number(sec) || 0;
  if (v >= 600) return 60;
  return v >= DUREE_LONGUE ? 15 : 5;
}

/** « 45 s », « 2 min », « 2 min 30 ». t : traduction, sous la clé menus. */
export function dureeCourte(t, sec) {
  const v = Math.max(0, Math.round(Number(sec) || 0));
  if (v < 60) return t('muscu.wk_sec', { n: v });
  const m = Math.floor(v / 60);
  const r = v % 60;
  return r
    ? t('muscu.av_wk_dur_ms', { m, s: String(r).padStart(2, '0') })
    : t('muscu.av_wk_dur_m', { m });
}

/** Durée d'une série : « 90 s » pour une tenue, « 30 min » pour une longue durée. */
export const texteDuree = (t, sec) =>
  dureeLongue(sec) ? dureeCourte(t, sec) : t('muscu.wk_sec', { n: sec });

/** Durée prévue : « 30-60 s », « 20-30 min », « 30 min ». */
export function plageDuree(t, min, max) {
  if (min === max) return texteDuree(t, min);
  if (!dureeLongue(max)) return t('muscu.wk_sec', { n: `${min}-${max}` });
  if (min % 60 === 0 && max % 60 === 0)
    return t('muscu.av_wk_dur_m', { m: `${min / 60}-${max / 60}` });
  return `${texteDuree(t, min)} - ${texteDuree(t, max)}`;
}

/** Compteur d'une longue durée : « 4:05 », « 1:02:05 ». */
export function chronoDuree(sec) {
  const v = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(v / 3600);
  const m = Math.floor((v % 3600) / 60);
  const s = String(v % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Minutes saisies (« 2,5 ») -> secondes ; undefined si illisible. */
export function minutesEnSecondes(txt, max = SEC_MAX_CARDIO) {
  const v = Number(String(txt == null ? '' : txt).trim().replace(',', '.'));
  if (!Number.isFinite(v) || v <= 0) return undefined;
  return Math.max(1, Math.min(max, Math.round(v * 60)));
}
