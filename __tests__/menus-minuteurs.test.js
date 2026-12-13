import {
  creerLibre,
  plusUneMinute,
  basculerLibre,
  arreterFinis,
  cleanLibres,
  resteDe,
  plusUneMinuteCuisson,
  plusUneMinuteEtape,
  MINUTEUR_MAX,
} from '../lib/menus/minuteurs';

describe('minuteurs du mode cuisine', () => {
  test('minuteur libre lancé tout de suite, durée bornée', () => {
    const m = creerLibre(5, 'a', 1000);
    expect(m).toEqual({ id: 'a', total: 300, left: 300, endAt: 301000 });
    expect(creerLibre(999, 'b', 0).total).toBe(MINUTEUR_MAX * 60);
    expect(creerLibre(0, 'c', 0).total).toBe(60);
    expect(resteDe(m, 61000)).toBe(240);
  });

  test('+1 min : en marche, en pause, fini', () => {
    const m = creerLibre(1, 'a', 0);
    const enMarche = plusUneMinute(m, 30000);
    expect(enMarche.endAt).toBe(120000);
    expect(enMarche.total).toBe(120);
    const pause = basculerLibre(m, 30000);
    expect(pause).toMatchObject({ endAt: null, left: 30 });
    expect(plusUneMinute(pause, 40000)).toMatchObject({ endAt: null, left: 90 });
    const fini = { id: 'a', total: 60, left: 0, endAt: null };
    expect(plusUneMinute(fini, 5000)).toMatchObject({ left: 60, endAt: 65000 });
    // reprise
    expect(basculerLibre(pause, 50000)).toMatchObject({ left: 30, endAt: 80000 });
  });

  test('arrêt des minuteurs finis', () => {
    const l = [creerLibre(1, 'a', 0), creerLibre(2, 'b', 0)];
    const r = arreterFinis(l, 60000);
    expect(r.finis).toEqual(['a']);
    expect(r.list[0]).toMatchObject({ left: 0, endAt: null });
    expect(arreterFinis(l, 1000).list).toBe(l);
  });

  test('relecture du stockage', () => {
    const l = cleanLibres(
      [
        creerLibre(1, 'a', 0),
        { id: 'b', total: 60, left: 20, endAt: null },
        { id: '', total: 5 },
        null,
      ],
      120000
    );
    expect(l).toEqual([
      { id: 'a', total: 60, left: 0, endAt: null },
      { id: 'b', total: 60, left: 20, endAt: null },
    ]);
  });

  test('+1 min sur une cuisson et une étape du mode cuisine', () => {
    const S = {
      st: [
        { s: 'run', r: 30, pz: false },
        { s: 'todo', r: 0, pz: false },
      ],
      cooks: [
        { k: 'eau', r: 100, tot: 600, ok: false },
        { k: 'four', r: 0, tot: 1, ok: true },
      ],
    };
    const a = plusUneMinuteCuisson(S, 'eau');
    expect(a.cooks[0]).toMatchObject({ r: 160, tot: 660 });
    expect(plusUneMinuteCuisson(S, 'four')).toBe(S);
    const b = plusUneMinuteEtape(S, 0);
    expect(b.st[0].r).toBe(90);
    expect(plusUneMinuteEtape(S, 1)).toBe(S);
    expect(S.st[0].r).toBe(30);
  });
});
