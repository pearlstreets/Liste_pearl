// ⏮ de la séance (demande du 22/12) : recommencer la série entamée, puis revenir à l'exercice d'avant.
import { actionFlecheGauche } from '../components/menus/muscu/seanceRegles';

const lire = (f) => require('fs').readFileSync(require('path').join(__dirname, '../components/menus/muscu', f), 'utf8');

describe('flèche gauche de la séance', () => {
  test('série entamée : recommencer ; revenue au début ou pas lancée : précédent', () => {
    expect(actionFlecheGauche({ enSerie: true, count: 3, sec: false })).toBe('recommencer');
    expect(actionFlecheGauche({ enSerie: true, count: 1, sec: false })).toBe('recommencer');
    expect(actionFlecheGauche({ enSerie: true, count: 0, sec: false })).toBe('precedent');
    expect(actionFlecheGauche({ enSerie: false, count: 3, sec: false })).toBe('precedent');
  });
  test('exercice en secondes : 3 s pour revenir en arrière après avoir recommencé', () => {
    expect(actionFlecheGauche({ enSerie: true, count: 2, sec: true })).toBe('precedent');
    expect(actionFlecheGauche({ enSerie: true, count: 3, sec: true })).toBe('recommencer');
  });
  test('WorkoutScreen.js : remise à zéro, icône et libellé câblés', () => {
    const src = lire('WorkoutScreen.js');
    expect(src).toContain('onPress={onFleche}');
    expect(src).toContain('disabled={flecheOff}');
    expect(src).toContain("t(recommence ? 'cook.k.restart' : 'muscu.wk_col_prev')");
    expect(src).toContain("recommence ? 'refresh' : ");
  });
  test('écran couché : « Précédent » à gauche de « Recommencer », deux boutons séparés (31/12)', () => {
    const src = lire('PlayerLandscape.js');
    const prec = src.indexOf('onPress={onPrecedent}');
    const rec = src.indexOf('onPress={onRecommencer}');
    expect(prec).toBeGreaterThan(-1);
    expect(rec).toBeGreaterThan(prec);
    expect(src.indexOf("t('muscu.av_wk_p_next')")).toBeGreaterThan(rec);
    expect(src).toContain("btns: { flexDirection: 'row', alignItems: 'center', gap: 10 }");
    expect(src).toContain('icone="contract-outline"');
  });
  test('agrandir ne coupe pas la musique, et aucun son fini ne coupe l’audio de l’app', () => {
    const src = lire('PlayerLandscape.js');
    expect(src).toContain("enSerie: phase === 'work' && hasCur, reglage: prefs.music");
    expect(src).not.toContain('setMusic(false)');
    const fs = require('fs');
    const path = require('path');
    for (const f of ['services/muscuAudio.js', 'lib/natif/sons.js'])
      expect(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).toContain('keepAudioSessionActive: true');
  });
});
