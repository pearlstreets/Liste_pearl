// Onglet Progrès : séance commencée mais pas terminée visible en haut, « Reprendre » (même chemin que
// l'accueil : ouverture du lecteur de séance) et « Réinitialiser » confirmé qui l'efface.
const fs = require('fs');
const path = require('path');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const panel = lire('components/menus/muscu/ProgressPanel.js');
const ecran = lire('components/menus/MuscuScreen.js');
const LANGUES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];

describe('Progrès : séance non terminée', () => {
  const carte = panel.slice(
    panel.indexOf('function SeanceNonTerminee'),
    panel.indexOf('export default function ProgressPanel')
  );

  it('carte lue depuis la séance active, nom, date de début, séries faites et exercices commencés', () => {
    expect(carte).toMatch(/const \{[^}]*\bactive\b[^}]*\bdiscard\b[^}]*\} = useMuscu\(\)/);
    expect(carte).toMatch(/if \(!active\) return null;/);
    expect(carte).toMatch(/dayName\(active\)/);
    expect(carte).toMatch(/longDate\(cle, lang\)/);
    expect(carte).toMatch(/active\.startedAt/);
    expect(carte).toMatch(/t\('muscu\.pr_enCoursSeries', \{ count: faites, n: faites \}\)/);
    expect(carte).toMatch(/commences\.map/);
  });

  it('affichée en haut, avant les tuiles et la carte vide (gardée en dessous)', () => {
    const rendu = panel.slice(panel.indexOf('<SeanceNonTerminee'));
    expect(rendu.indexOf('<SeanceNonTerminee')).toBeLessThan(rendu.indexOf('s.statsRow'));
    expect(rendu.indexOf('s.statsRow')).toBeLessThan(rendu.indexOf("t('muscu.pr_emptyTitle')"));
  });

  it('Reprendre (vert lime) ouvre la séance comme l\'accueil ; Réinitialiser confirmé appelle discard', () => {
    expect(carte).toMatch(/<BlackButton\s+label=\{t\('muscu\.pr_enCoursResume'\)\}[\s\S]*?onPress=\{onReprendre\}/);
    expect(carte).toMatch(/<BlackButton\s+white\s+label=\{t\('muscu\.pr_enCoursReset'\)\}[\s\S]*?onPress=\{reinitialiser\}/);
    expect(carte).toMatch(
      /ask\(t\('muscu\.pr_enCoursResetTitle'\), t\('muscu\.pr_enCoursResetText'\), \[[\s\S]*?style: 'cancel'[\s\S]*?style: 'destructive', onPress: \(\) => discard\(\)/
    );
    expect(ecran).toMatch(/<ProgresDiffere[\s\S]*?onReprendre=\{openWorkout\}/);
    expect(ecran).toMatch(/const openWorkout = \(\) => setWorkout\(true\);/);
  });

  it('mode lecture : aucun bouton', () => {
    expect(carte).toMatch(/\{lecture \? null : \(\s*<>\s*<BlackButton/);
  });

  it('clés présentes dans les 13 langues', () => {
    for (const l of LANGUES) {
      const m = JSON.parse(lire(`locales/${l}.json`)).menus.muscu;
      for (const k of [
        'pr_enCoursTitle',
        'pr_enCoursSeries_one',
        'pr_enCoursSeries_other',
        'pr_enCoursResume',
        'pr_enCoursReset',
        'pr_enCoursResetTitle',
        'pr_enCoursResetText',
      ]) {
        expect(typeof m[k]).toBe('string');
        expect(m[k].length).toBeGreaterThan(0);
      }
    }
    const fr = JSON.parse(lire('locales/fr.json')).menus.muscu;
    expect(fr.pr_enCoursResetTitle).toBe('Réinitialiser cette séance ?');
    expect(fr.pr_enCoursResetText).toBe('Les séries notées de cette séance seront effacées.');
  });
});
