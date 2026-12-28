// Séance de muscu : la fenêtre Apple « Quitter la séance ? » est remplacée par la feuille du bas
// « Faire une pause ? » (FeuilleQuitter), mêmes actions et mêmes cas qu'avant.
const fs = require('fs');
const path = require('path');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const seance = lire('components/menus/muscu/WorkoutScreen.js');
const feuille = lire('components/menus/muscu/FeuilleQuitter.js');
const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];

const corps = (src, debut, fin) => {
  const i = src.indexOf(debut);
  expect(i).toBeGreaterThan(-1);
  const j = src.indexOf(fin, i);
  expect(j).toBeGreaterThan(i);
  return src.slice(i, j);
};

describe('Quitter la séance : feuille du bas', () => {
  it("plus d'alerte « Quitter la séance ? » : onQuit ouvre la feuille, mêmes cas qu'avant", () => {
    const q = corps(seance, 'const onQuit = () => {', 'quitRef.current = onQuit;');
    expect(q).not.toMatch(/wk_quit_title|ask\(/);
    // Bilan ou pas de séance : fermer ; rien de noté : effacer et fermer ; sinon la feuille.
    expect(q).toMatch(/if \(summary \|\| !active\) \{\s*onClose\(\);\s*return;/);
    expect(q).toMatch(/if \(!done\) \{\s*setRest\(null\);\s*discard\(\);\s*onClose\(\);\s*return;/);
    expect(q).toMatch(/setSheet\(null\);\s*setQuitter\(true\);/);
    // Reprendre plus tard = fermer sans effacer ; Abandonner = effacer puis fermer.
    expect(q).toMatch(/const quitterPlusTard = \(\) => \{\s*if \(!personneId\) noterPlusTard\(active && active\.id\);\s*setQuitter\(false\);\s*onClose\(\);\s*\}/);
    expect(q).toMatch(/const quitterAbandon = \(\) => \{\s*setQuitter\(false\);\s*setRest\(null\);\s*discard\(\);\s*onClose\(\);/);
  });

  it('la feuille est montée avec l’avancée de la séance active et les trois actions', () => {
    expect(seance).toMatch(/import FeuilleQuitter, \{ avanceeExercices \} from '\.\/FeuilleQuitter';/);
    const f = corps(seance, '<FeuilleQuitter', '/>');
    expect(f).toMatch(/visible=\{quitter\}/);
    expect(f).toMatch(/\{\.\.\.avanceeExercices\(active\)\}/);
    expect(f).toMatch(/onContinuer=\{\(\) => setQuitter\(false\)\}/);
    expect(f).toMatch(/onPlusTard=\{quitterPlusTard\}/);
    expect(f).toMatch(/onAbandonner=\{quitterAbandon\}/);
  });

  it('avancée : exercices avec au moins une série faite, sur le total', () => {
    const src = corps(feuille, 'export function avanceeExercices', '\n}\n');
    // eslint-disable-next-line no-new-func
    const fn = new Function(`${src.replace('export function', 'function')}\n}\nreturn avanceeExercices;`)();
    expect(fn(null)).toEqual({ fait: 0, total: 0 });
    expect(
      fn({
        exercises: [
          { sets: [{ done: true }, { done: false }] },
          { sets: [{ done: false }] },
          { sets: [{ done: true }] },
          { sets: [] },
        ],
      })
    ).toEqual({ fait: 2, total: 4 });
  });

  it('contenu : poignée, titre, avancée, barre, boutons vert et beige, lien rouge', () => {
    expect(feuille).toMatch(/<ZoneFermer glisser=\{glisser\}/);
    expect(feuille).toMatch(/useGlisserPourFermer\(onContinuer\)/);
    expect(feuille).toMatch(/onRequestClose=\{onContinuer\}/);
    expect(feuille).toMatch(/<Pressable style=\{StyleSheet\.absoluteFill\} onPress=\{onContinuer\}/);
    expect(feuille).toMatch(/muscu\.wk_pause_title/);
    expect(feuille).toMatch(/muscu\.wk_pause_sub', \{ count: fait, fait, total \}/);
    expect(feuille).toMatch(/muscu\.wk_pause_kept/);
    expect(feuille).toMatch(/muscu\.wk_pause_continue[\s\S]*icon="play"\s*onPress=\{onContinuer\}/);
    expect(feuille).toMatch(/onPress=\{onPlusTard\}[\s\S]*bookmark-outline[\s\S]*muscu\.wk_quit_later/);
    expect(feuille).toMatch(/onPress=\{onAbandonner\}[\s\S]*muscu\.wk_discard/);
    expect(feuille).toMatch(/barre: \{[^}]*backgroundColor: A\.rest/);
    expect(feuille).toMatch(/remplie: \{[^}]*backgroundColor: MARCHE\.accent/);
    expect(feuille).toMatch(/plusTard: \{[^}]*backgroundColor: A\.rest/);
    expect(feuille).toMatch(/abandonTxt: \{[^}]*color: MARCHE\.danger/);
  });

  it('apparition : glissement + voile, marge du bas de la zone sûre', () => {
    expect(feuille).toMatch(/Animated\.parallel\(\[/);
    expect(feuille).toMatch(/opacity: voile/);
    expect(feuille).toMatch(/translateY: monte/);
    expect(feuille).toMatch(/paddingBottom: Math\.max\(16, insets\.bottom \+ 8\)/);
  });

  it('clés dans les 13 langues', () => {
    for (const l of LANGS) {
      const m = JSON.parse(lire(`locales/${l}.json`)).menus.muscu;
      for (const k of ['wk_pause_title', 'wk_pause_kept', 'wk_pause_continue', 'wk_pause_sub_other', 'wk_quit_later', 'wk_discard'])
        expect([l, k, typeof m[k]]).toEqual([l, k, 'string']);
      expect(m.wk_pause_sub_other).toMatch(/\{\{fait\}\}[\s\S]*\{\{total\}\}|\{\{total\}\}[\s\S]*\{\{fait\}\}/);
    }
  });
});
