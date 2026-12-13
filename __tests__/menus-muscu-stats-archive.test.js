import { clesArchivePersonne, seancesArchivees } from '../lib/menus/muscuStatsArchive';

const seance = (id, startedAt, exId = 'bench_press') => ({
  id,
  startedAt,
  endedAt: startedAt + 3600000,
  exercises: [{ exId, sets: [{ reps: 8, kg: 60, done: true }] }],
});

describe('clesArchivePersonne', () => {
  const cles = [
    'MENUS_MUSCU_LOG',
    'MENUS_MUSCU_LOG_ARCHIVE_2024',
    'MENUS_MUSCU_LOG_ARCHIVE_2025',
    'MENUS_MUSCU_LOG_ARCHIVE_2025__m2',
    'MENUS_MUSCU_LOG_ARCHIVE_2025_BAK_1700000000000',
    'MENUS_MUSCU_LOG_ARCHIVE_abcd',
    null,
  ];
  it('personne principale : clés sans suffixe, année récente d’abord', () => {
    expect(clesArchivePersonne(cles, null)).toEqual([
      'MENUS_MUSCU_LOG_ARCHIVE_2025',
      'MENUS_MUSCU_LOG_ARCHIVE_2024',
    ]);
  });
  it('autre personne : seulement ses clés', () => {
    expect(clesArchivePersonne(cles, 'm2')).toEqual(['MENUS_MUSCU_LOG_ARCHIVE_2025__m2']);
    expect(clesArchivePersonne(cles, 'm3')).toEqual([]);
  });
  it('entrée absente ou illisible', () => {
    expect(clesArchivePersonne(undefined, null)).toEqual([]);
  });
});

describe('seancesArchivees', () => {
  it('lit, ignore l’illisible, retire le journal et les doublons, plus récente d’abord', () => {
    const t0 = 1.7e12;
    const bruts = [
      JSON.stringify([seance('a', t0), seance('b', t0 + 86400000)]),
      '{pas du json',
      JSON.stringify({ pas: 'une liste' }),
      JSON.stringify([seance('b', t0 + 86400000), seance('c', t0 + 2 * 86400000), { x: 1 }]),
    ];
    const r = seancesArchivees(bruts, new Set(['c']));
    expect(r.map((x) => x.id)).toEqual(['b', 'a']);
  });
  it('séance non terminée ignorée, entrée vide sans erreur', () => {
    const s = seance('d', 1.7e12);
    delete s.endedAt;
    expect(seancesArchivees([JSON.stringify([s])], [])).toEqual([]);
    expect(seancesArchivees(null, null)).toEqual([]);
  });
});
