// « Agrandir » pendant l'échauffement (31/12) : le lecteur valide la série d'échauffement sans rien noter.
const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '../components/menus/muscu', f), 'utf8');
const ws = lire('WorkoutScreen.js');
const pl = lire('PlayerLandscape.js');

describe('agrandir pendant l’échauffement', () => {
  it('le bouton est toujours là, l’échauffement est transmis au lecteur', () => {
    const avant = ws.slice(ws.indexOf('icone="expand-outline"') - 200, ws.indexOf('icone="expand-outline"'));
    expect(avant).not.toMatch(/inWarm \?/);
    const p = ws.slice(ws.indexOf('<PlayerLandscape'));
    expect(p).toMatch(/inWarm && wCur\s*\?\s*\{ cle: repKey, kg: wCur\.kg, reps: wCur\.reps/);
    expect(p).toMatch(/onChauffe=\{\(\) => setWDone\(noterEchauffements\(wKey, wCount \+ 1\)\)\}/);
  });

  it('valider l’échauffement sort avant toute écriture de la séance et des records', () => {
    const c = pl.slice(pl.indexOf('const complete = useCallback'), pl.indexOf('// Horloge des répétitions'));
    const sortie = c.slice(c.indexOf('if (w) {'), c.indexOf('const xx = '));
    expect(sortie).toMatch(/w\.faite\(\)/);
    expect(sortie).toMatch(/warm: true/);
    expect(sortie).toMatch(/return;/);
    expect(sortie).not.toMatch(/setActive|beatsRecord|done: true/);
    expect(c.indexOf('if (w) {')).toBeLessThan(c.indexOf('setActive({'));
  });

  it('un double appui ne valide qu’une série d’échauffement', () => {
    expect(pl).toMatch(/chauffeRef\.current = null;/);
  });
});
