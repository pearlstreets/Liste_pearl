// Rappels Muscu : avance du rappel de séance, pesée hebdomadaire, séance manquée le lendemain matin.
import {
  cleanReminders,
  defaultReminders,
  seanceReminderInfo,
  missedSessionDays,
  buildReminderSchedule,
  anyReminderOn,
} from '../lib/menus/reminders';

// Lundi, mercredi, vendredi à 18 h.
const fiche = {
  sex: 'm',
  age: 30,
  heightCm: 178,
  weightKg: 75,
  trainDays: 3,
  trainWeekdays: [0, 2, 4],
  trainHour: 18,
};
const t = (k) => k;
// Mercredi 16 décembre 2026, 10 h.
const now = new Date(2026, 11, 16, 10, 0);

describe('réglages Muscu des rappels', () => {
  it('lisent les anciens réglages sans rien perdre', () => {
    const r = cleanReminders({ seance: { on: true }, pesee: { on: true, hour: 6, minute: 0 } });
    expect(r.seance).toEqual({ on: true, avance: 60 });
    expect(r.pesee).toEqual({ on: true, hour: 6, minute: 0, weekday: null });
    expect(r.manquee).toEqual(defaultReminders().manquee);
  });

  it('gardent les nouveaux champs valides et rejettent les autres', () => {
    const r = cleanReminders({
      seance: { on: true, avance: 30 },
      pesee: { on: true, hour: 7, minute: 0, weekday: 6 },
      manquee: { on: true, hour: 9, minute: 30 },
    });
    expect(r.seance.avance).toBe(30);
    expect(r.pesee.weekday).toBe(6);
    expect(r.manquee).toEqual({ on: true, hour: 9, minute: 30 });
    const bad = cleanReminders({ seance: { on: true, avance: 7 }, pesee: { weekday: 9 }, manquee: 'x' });
    expect(bad.seance.avance).toBe(60);
    expect(bad.pesee.weekday).toBeNull();
    expect(bad.manquee.on).toBe(false);
  });

  it('comptent la séance manquée comme un rappel actif', () => {
    expect(anyReminderOn({ manquee: { on: true } })).toBe(true);
    expect(anyReminderOn({})).toBe(false);
  });
});

describe('avance du rappel de séance', () => {
  it('suit l’avance choisie, une heure par défaut', () => {
    expect(seanceReminderInfo(fiche)).toMatchObject({ hour: 17, minute: 0 });
    expect(seanceReminderInfo(fiche, 15)).toMatchObject({ hour: 17, minute: 45 });
    expect(seanceReminderInfo(fiche, 0)).toMatchObject({ hour: 18, minute: 0 });
    expect(seanceReminderInfo(fiche, 999)).toMatchObject({ hour: 17, minute: 0 });
  });
});

describe('séance manquée', () => {
  it('rappelle le lendemain matin chaque jour prévu sans séance notée', () => {
    // Lundi 14 fait, mercredi 16 pas encore : hier (mardi) n'était pas un jour prévu.
    const log = [{ date: '2026-12-14' }];
    const jours = missedSessionDays({ muscu: fiche, log, hour: 8, minute: 0, now });
    expect(jours.map((j) => j.day)).toEqual(['2026-12-16', '2026-12-18', '2026-12-21']);
    expect(jours[0].at).toEqual(new Date(2026, 11, 17, 8, 0));
  });

  it('rappelle ce matin la séance d’hier si l’heure n’est pas passée', () => {
    const jeudiTot = new Date(2026, 11, 17, 7, 0);
    const jours = missedSessionDays({ muscu: fiche, log: [], hour: 8, minute: 0, now: jeudiTot });
    expect(jours[0].day).toBe('2026-12-16');
    const tard = new Date(2026, 11, 17, 9, 0);
    expect(missedSessionDays({ muscu: fiche, log: [], hour: 8, minute: 0, now: tard })[0].day).toBe(
      '2026-12-18'
    );
  });

  it('retire le rappel dès que la séance du jour est notée', () => {
    const log = [{ date: '2026-12-16' }];
    const jours = missedSessionDays({ muscu: fiche, log, hour: 8, minute: 0, now });
    expect(jours.map((j) => j.day)).not.toContain('2026-12-16');
  });

  it('ne lève jamais sur une fiche ou un journal illisibles', () => {
    expect(missedSessionDays({ muscu: null, log: null, hour: 8, minute: 0, now })).toEqual([]);
    expect(missedSessionDays({ muscu: fiche, log: 'x', hour: 8, minute: 0, now }).length).toBe(3);
  });
});

describe('calendrier', () => {
  it('pesée une fois par semaine quand un jour est choisi, sinon chaque jour', () => {
    const hebdo = buildReminderSchedule({
      reminders: { pesee: { on: true, hour: 7, minute: 0, weekday: 0 } },
      t,
      now,
    });
    expect(hebdo[0].trigger).toEqual({ type: 'weekly', weekday: 2, hour: 7, minute: 0 });
    const quotidien = buildReminderSchedule({ reminders: { pesee: { on: true } }, t, now });
    expect(quotidien[0].trigger.type).toBe('daily');
  });

  it('ajoute les rappels de séance manquée avec des identifiants stables', () => {
    const out = buildReminderSchedule({
      reminders: { manquee: { on: true, hour: 8, minute: 0 } },
      muscu: fiche,
      log: [],
      t,
      now,
    });
    expect(out.map((x) => x.identifier)).toEqual([
      'menus-rappel-manquee-2026-12-16',
      'menus-rappel-manquee-2026-12-18',
      'menus-rappel-manquee-2026-12-21',
    ]);
    expect(out[0].content.data.target).toBe('today');
    expect(out[0].trigger.type).toBe('date');
  });
});
