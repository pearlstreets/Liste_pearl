// Rappels Muscu : avance du rappel de séance, pesée hebdomadaire, séance manquée le lendemain matin.
import {
  cleanReminders,
  defaultReminders,
  seanceReminderInfo,
  missedSessionDays,
  buildReminderSchedule,
  anyReminderOn,
  journalAvecSuivi,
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

// Séances déplacées, passées ou déjà faites (mercredi 16 décembre 2026, 10 h ; séances lundi, mercredi, vendredi).
describe('séances déplacées ou déjà faites', () => {
  const program = { days: [{ id: 'j1' }, { id: 'j2' }] };
  const reminders = {
    seance: { on: true, avance: 60 },
    manquee: { on: true, hour: 8, minute: 0 },
  };
  const iso = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const calendrier = (o) =>
    buildReminderSchedule({ reminders, muscu: fiche, program, log: [], t, now, ...o });
  const seances = (out) => out.filter((x) => x.identifier.startsWith('menus-rappel-seance-'));
  const dates = (out) => seances(out).map((x) => iso(x.trigger.date));
  const manquees = (out) =>
    out
      .filter((x) => x.identifier.startsWith('menus-rappel-manquee-'))
      .map((x) => x.identifier.slice('menus-rappel-manquee-'.length));
  const lundiFait = [{ date: '2026-12-14' }];
  const deplacee = { ...fiche, moves: { '2026-12-16': 'rest', '2026-12-17': 'j2' } };

  it('déplacée du mercredi au jeudi : rappel jeudi, plus rien mercredi', () => {
    const out = calendrier({ muscu: deplacee, log: lundiFait });
    expect(dates(out)).toEqual(['2026-12-17', '2026-12-18']);
    expect(manquees(out)).toEqual(['2026-12-17', '2026-12-18']);
    // « On reprend ? » : premier jour prévu dès 3 jours après jeudi, donc lundi.
    const reprise = out.find((x) => x.identifier === 'menus-rappel-reprise');
    expect(iso(reprise.trigger.date)).toBe('2026-12-21');
  });

  it('passée : ni rappel ni séance manquée', () => {
    const out = calendrier({
      muscu: { ...fiche, moves: { '2026-12-16': 'skip' } },
      log: lundiFait,
    });
    expect(dates(out)).toEqual(['2026-12-18']);
    // Lundi 21 : jour de « On reprend ? », donc pas de séance manquée en plus.
    expect(manquees(out)).toEqual(['2026-12-18']);
  });

  it('déjà faite aujourd’hui : le rappel du jour se tait', () => {
    const out = calendrier({ log: [...lundiFait, { date: '2026-12-16' }] });
    expect(dates(out)).not.toContain('2026-12-16');
    expect(dates(out)).toContain('2026-12-18');
  });

  it('notée à la main dans le suivi du jour : comptée comme faite', () => {
    const suivi = {
      jours: {
        '2026-12-16': { repas: [], seance: { faite: true, minutes: 45 } },
        '2026-12-15': { repas: [], seance: { faite: false, minutes: 0 } },
      },
    };
    const log = journalAvecSuivi(lundiFait, suivi);
    expect(log.map((x) => x.date)).toEqual(['2026-12-14', '2026-12-16']);
    expect(dates(calendrier({ log }))).not.toContain('2026-12-16');
    expect(journalAvecSuivi(null, null)).toEqual([]);
  });

  it('une seule séance par semaine, passée : l’absence part de la suivante', () => {
    const out = calendrier({
      muscu: { ...fiche, trainDays: 1, trainWeekdays: [2], moves: { '2026-12-16': 'skip' } },
      log: [{ date: '2026-12-09' }],
    });
    expect(seances(out)).toEqual([]);
    const reprise = out.find((x) => x.identifier === 'menus-rappel-reprise');
    expect(iso(reprise.trigger.date)).toBe('2026-12-30');
  });

  // Jour de semaine (0 = lundi) → 'hebdo' ou dates programmées, dans l'ordre.
  const parJour = (out) => {
    const par = {};
    for (const x of seances(out)) {
      const d = x.identifier.slice('menus-rappel-seance-'.length)[0];
      if (x.trigger.type === 'date') (par[d] = par[d] || []).push(iso(x.trigger.date));
      else par[d] = 'hebdo';
    }
    return par;
  };
  const suiviFait = (...jours) => ({
    jours: Object.fromEntries(
      jours.map((d) => [d, { repas: [], seance: { faite: true, minutes: 40 } }])
    ),
  });

  it('journal vide : hebdomadaire, et les jours déplacés continuent les semaines suivantes', () => {
    const out = calendrier({ muscu: deplacee });
    // Mercredi : à partir de la semaine suivante, plusieurs semaines. Jeudi : une fois, cette semaine.
    expect(parJour(out)).toEqual({
      0: 'hebdo',
      2: ['2026-12-23', '2026-12-30', '2027-01-06', '2027-01-13'],
      3: ['2026-12-17'],
      4: 'hebdo',
    });
    const ids = out.map((x) => x.identifier);
    expect(new Set(ids).size).toBe(ids.length);
    // Rouverte le lendemain du mercredi déplacé : tout redevient hebdomadaire.
    const apres = calendrier({ muscu: deplacee, now: new Date(2026, 11, 17, 20, 0) });
    expect(parJour(apres)).toEqual({ 0: 'hebdo', 2: 'hebdo', 4: 'hebdo' });
  });

  it('journal vide : une autre semaine déjà passée est sautée, sans perdre les suivantes', () => {
    const moves = { '2026-12-16': 'skip', '2026-12-23': 'skip', '2027-01-06': 'rest' };
    expect(parJour(calendrier({ muscu: { ...fiche, moves } }))[2]).toEqual([
      '2026-12-30',
      '2027-01-13',
    ]);
  });

  it('journal vide et une coche ancienne : rappels hebdomadaires toujours programmés', () => {
    const out = calendrier({ suivi: suiviFait('2026-11-02') });
    expect(parJour(out)).toEqual({ 0: 'hebdo', 2: 'hebdo', 4: 'hebdo' });
    expect(manquees(out)).toEqual(['2026-12-16', '2026-12-18', '2026-12-21']);
    expect(out.some((x) => x.identifier === 'menus-rappel-reprise')).toBe(false);
  });

  it('journal vide et séance cochée aujourd’hui : seul ce jour se tait', () => {
    const out = calendrier({ suivi: suiviFait('2026-12-16') });
    expect(parJour(out)).toEqual({
      0: 'hebdo',
      2: ['2026-12-23', '2026-12-30', '2027-01-06', '2027-01-13'],
      4: 'hebdo',
    });
    expect(manquees(out)).toEqual(['2026-12-18', '2026-12-21']);
  });

  it('journal rempli : une séance cochée à la main repousse l’absence', () => {
    const out = calendrier({ log: [{ date: '2026-12-09' }], suivi: suiviFait('2026-12-14') });
    expect(dates(out)).toEqual(['2026-12-16', '2026-12-18']);
    const reprise = out.find((x) => x.identifier === 'menus-rappel-reprise');
    expect(iso(reprise.trigger.date)).toBe('2026-12-21');
  });

  it('place limitée : les dates les plus lointaines partent en premier, jamais les autres rappels', () => {
    const tout = calendrier({ muscu: deplacee });
    const juste = calendrier({ muscu: deplacee, place: tout.length - 2 });
    expect(juste).toHaveLength(tout.length - 2);
    expect(parJour(juste)[2]).toEqual(['2026-12-23', '2026-12-30']);
    const plein = calendrier({ muscu: deplacee, place: 0 });
    expect(parJour(plein)).toEqual({
      0: 'hebdo',
      2: ['2026-12-23'],
      3: ['2026-12-17'],
      4: 'hebdo',
    });
    expect(manquees(plein)).toEqual(manquees(tout));
  });

  it('déplacement vers une séance disparue du programme : ignoré, comme dans la semaine affichée', () => {
    const out = calendrier({
      muscu: { ...fiche, moves: { '2026-12-17': 'inconnue' } },
      log: lundiFait,
    });
    expect(dates(out)).toEqual(['2026-12-16', '2026-12-18']);
  });
});
