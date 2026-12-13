// Import CSV de Strong et Hevy dans le journal Muscu (lib/menus/muscuStatsCsv.js).
import {
  lireCsv,
  lireDate,
  lireDuree,
  exercicePourNom,
  tableNoms,
  formatCsv,
  analyserCsv,
  nouvellesSeances,
} from '../lib/menus/muscuStatsCsv';

const STRONG = [
  'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE',
  '2024-01-15 08:30:00,"Push, lourd",1h 5m,Bench Press (Barbell),W,40,10,0,0,,,',
  '2024-01-15 08:30:00,"Push, lourd",1h 5m,Bench Press (Barbell),1,80,8,0,0,,,8',
  '2024-01-15 08:30:00,"Push, lourd",1h 5m,Bench Press (Barbell),2,80,7,0,0,,,',
  '2024-01-15 08:30:00,"Push, lourd",1h 5m,Lateral Raise (Dumbbell),1,10,15,0,0,,,',
  '2024-01-15 08:30:00,"Push, lourd",1h 5m,Plank,1,0,0,0,60,,,',
  '2024-01-15 08:30:00,"Push, lourd",1h 5m,Zumba Party,1,0,10,0,0,,,',
  '2024-01-17 18:00:00,Legs,45m,Squat (Barbell),1,100,5,0,0,,,',
].join('\n');

const HEVY = [
  '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
  '"Pull","20 Jan 2024, 07:00","20 Jan 2024, 08:10","","Lat Pulldown (Cable)","","","0","warmup","30","12","","",""',
  '"Pull","20 Jan 2024, 07:00","20 Jan 2024, 08:10","","Lat Pulldown (Cable)","","","1","normal","55","10","","",""',
  '"Pull","20 Jan 2024, 07:00","20 Jan 2024, 08:10","","Bicep Curl (Dumbbell)","","","0","normal","12.5","12","","",""',
  '"Pull","20 Jan 2024, 07:00","20 Jan 2024, 08:10","","Pull Up","","","0","failure","","8","","",""',
].join('\r\n');

describe('lecture du CSV', () => {
  test('guillemets, virgules et retours à la ligne', () => {
    expect(lireCsv('a,b\n"x, y","il a dit ""oui"""\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'il a dit "oui"'],
    ]);
    expect(lireCsv('a;b\r\n1,5;2')).toEqual([
      ['a', 'b'],
      ['1,5', '2'],
    ]);
    expect(lireCsv('')).toEqual([]);
    expect(lireCsv(null)).toEqual([]);
  });

  test('dates et durées', () => {
    expect(lireDate('2024-01-15 08:30:00')).toBe(new Date(2024, 0, 15, 8, 30).getTime());
    expect(lireDate('20 Jan 2024, 07:00')).toBe(new Date(2024, 0, 20, 7, 0).getTime());
    expect(lireDate('15/01/2024 08:30')).toBe(new Date(2024, 0, 15, 8, 30).getTime());
    expect(lireDate('2024-01-15T08:30:00Z')).toBe(Date.UTC(2024, 0, 15, 8, 30));
    expect(lireDate('Jan 20, 2024, 7:05 PM')).toBe(new Date(2024, 0, 20, 19, 5).getTime());
    expect(lireDate('Jan 20, 2024, 12:00 AM')).toBe(new Date(2024, 0, 20, 0, 0).getTime());
    expect(Number.isNaN(lireDate('n’importe quoi'))).toBe(true);
    expect(lireDuree('1h 5m')).toBe(65);
    expect(lireDuree('45m')).toBe(45);
    expect(lireDuree('3600')).toBe(60);
    expect(Number.isNaN(lireDuree(''))).toBe(true);
  });
});

describe('noms d’exercices', () => {
  test('Strong, Hevy et français', () => {
    expect(exercicePourNom('Bench Press (Barbell)')).toBe('developpe-couche');
    expect(exercicePourNom('Bench Press (Dumbbell)')).toBe('developpe-couche-halteres');
    expect(exercicePourNom('Incline Bench Press (Barbell)')).toBe('developpe-incline-barre');
    expect(exercicePourNom('Lat Pulldown (Cable)')).toBe('tirage-vertical');
    expect(exercicePourNom('Seated Row (Cable)')).toBe('tirage-horizontal');
    expect(exercicePourNom('Bent Over Row (Barbell)')).toBe('rowing-barre');
    expect(exercicePourNom('Romanian Deadlift (Barbell)')).toBe('souleve-roumain');
    expect(exercicePourNom('Deadlift (Barbell)')).toBe('souleve-de-terre');
    expect(exercicePourNom('Overhead Press (Barbell)')).toBe('developpe-militaire');
    expect(exercicePourNom('Lateral Raise (Cable)')).toBe('elevations-laterales-poulie');
    expect(exercicePourNom('Reverse Fly (Dumbbell)')).toBe('oiseau');
    expect(exercicePourNom('Hammer Curl (Dumbbell)')).toBe('curl-marteau');
    expect(exercicePourNom('Lying Leg Curl (Machine)')).toBe('leg-curl');
    expect(exercicePourNom('Triceps Pushdown (Cable)')).toBe('extension-poulie');
    expect(exercicePourNom('Skullcrusher (Barbell)')).toBe('barre-front');
    expect(exercicePourNom('Leg Press')).toBe('presse');
    expect(exercicePourNom('Leg Extension (Machine)')).toBe('leg-extension');
    expect(exercicePourNom('Bulgarian Split Squat')).toBe('squat-bulgare');
    expect(exercicePourNom('Squat (Barbell)')).toBe('squat');
    expect(exercicePourNom('Hip Thrust (Barbell)')).toBe('hip-thrust');
    expect(exercicePourNom('Seated Calf Raise')).toBe('mollets-assis');
    expect(exercicePourNom('Plank')).toBe('gainage');
    expect(exercicePourNom('Pull Up')).toBe('tractions');
    expect(exercicePourNom('Chin Up')).toBe('chin-up');
    expect(exercicePourNom('Face Pull (Cable)')).toBe('face-pull');
    expect(exercicePourNom('Développé couché')).toBe('developpe-couche');
    expect(exercicePourNom('Zumba Party')).toBeNull();
    expect(exercicePourNom('')).toBeNull();
  });

  test('noms traduits de l’app essayés en premier', () => {
    const t = tableNoms((id) => (id === 'squat' ? 'Kniebeuge' : `x-${id}`));
    expect(exercicePourNom('Kniebeuge', t)).toBe('squat');
    expect(tableNoms(null).size).toBe(0);
  });
});

describe('analyse et fusion', () => {
  test('format reconnu', () => {
    expect(formatCsv(['Date', 'Workout Name', 'Exercise Name'])).toBe('strong');
    expect(formatCsv(['title', 'start_time', 'exercise_title'])).toBe('hevy');
    expect(formatCsv(['a', 'b'])).toBeNull();
  });

  test('Strong : séances, échauffements ignorés, secondes, inconnus', () => {
    const r = analyserCsv(STRONG);
    expect(r.format).toBe('strong');
    expect(r.seances).toHaveLength(2);
    const push = r.seances[0];
    expect(push.name).toBe('Push, lourd');
    expect(push.endedAt - push.startedAt).toBe(65 * 60000);
    const bench = push.exercises.find((x) => x.exId === 'developpe-couche');
    expect(bench.sets).toHaveLength(2);
    expect(bench.sets[0]).toMatchObject({ kg: 80, reps: 8, done: true, rpe: 8 });
    expect(push.exercises.find((x) => x.exId === 'gainage').sets[0].reps).toBe(60);
    expect(r.inconnus).toEqual(['Zumba Party']);
    expect(r.seriesIgnorees).toBe(2);
  });

  test('Hevy : fin de séance, poids du corps, livres', () => {
    const r = analyserCsv(HEVY);
    expect(r.format).toBe('hevy');
    expect(r.seances).toHaveLength(1);
    const s = r.seances[0];
    expect(s.endedAt - s.startedAt).toBe(70 * 60000);
    expect(s.exercises.map((x) => x.exId)).toEqual([
      'tirage-vertical',
      'curl-halteres',
      'tractions',
    ]);
    expect(s.exercises[0].sets).toHaveLength(1);
    expect(s.exercises[2].sets[0].kg).toBeNull();
    const lbs = analyserCsv(HEVY.replace('"weight_kg"', '"weight_lbs"'));
    expect(lbs.seances[0].exercises[0].sets[0].kg).toBe(24.9);
  });

  test('texte invalide', () => {
    expect(analyserCsv('').erreur).toBe('vide');
    expect(analyserCsv('a,b\n1,2').erreur).toBe('format');
    expect(analyserCsv(undefined).seances).toEqual([]);
    // En-tête Strong mais dates illisibles : format non reconnu plutôt que « rien de nouveau ».
    expect(analyserCsv(STRONG.replace(/2024-01-1\d \d\d:\d\d:\d\d/g, 'hier')).erreur).toBe(
      'format'
    );
  });

  test('fusion sans doublon (même id, même heure, doublons de l’import)', () => {
    const { seances } = analyserCsv(STRONG);
    expect(nouvellesSeances([], seances)).toHaveLength(2);
    expect(nouvellesSeances(seances, seances)).toHaveLength(0);
    const faiteDansApp = [{ id: 'app1', startedAt: seances[0].startedAt + 2 * 60000 }];
    expect(nouvellesSeances(faiteDansApp, seances)).toHaveLength(1);
    expect(nouvellesSeances(null, [...seances, ...seances])).toHaveLength(2);
    expect(nouvellesSeances([null], null)).toEqual([]);
  });
});
