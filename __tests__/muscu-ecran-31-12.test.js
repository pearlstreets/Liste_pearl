// Écran de séance refait (demande du 31/12) : vidéo et trois étapes ensemble, tout sur un écran, carte de record.
const fs = require('fs');
const path = require('path');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const { creerHorloge } = require('../lib/menus/muscuHorloge');
const { cadreDe, etapeDe, gesteDe } = require('../lib/menus/muscuGeste');
const { GESTES } = require('../lib/menus/muscuGesteData');

const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
const trad = (l) => {
  const m = JSON.parse(lire(`locales/${l}.json`)).menus;
  return (k) => k.split('.').reduce((o, x) => (o == null ? o : o[x]), m) || k;
};

test('horloge : la vidéo et les étapes reçoivent la même position', () => {
  const h = creerHorloge();
  const a = [];
  const b = [];
  const fin = h.suivre((v) => a.push(v));
  h.suivre((v) => b.push(v));
  h.poser(0.25);
  fin();
  h.poser(0.5);
  expect(a[a.length - 1]).toBe(0.25);
  expect(b[b.length - 1]).toBe(0.5);
  expect(h.lire()).toBe(0.5);
});

test('étape allumée : 1 avant de commencer, 2 à l’aller, 3 au retour', () => {
  expect(etapeDe(false, 0.4, 0.5)).toBe(0);
  expect(etapeDe(true, 0.1, 0.5)).toBe(1);
  expect(etapeDe(true, 0.7, 0.5)).toBe(2);
});

test('cadrage et bout du geste toujours dans les bornes', () => {
  for (const id of [...Object.keys(GESTES), 'inconnu']) {
    const c = cadreDe(id);
    expect(c.large).toBeGreaterThan(0.1);
    expect(c.large).toBeLessThanOrEqual(1);
    expect(c.bout).toBeGreaterThanOrEqual(0.15);
    expect(c.bout).toBeLessThanOrEqual(0.85);
  }
});

test.each(LANGS)('%s : trois étapes et l’erreur traduites pour chaque exercice', (l) => {
  const t = trad(l);
  for (const id of Object.keys(GESTES)) {
    const g = gesteDe(t, id);
    const textes = [...g.etapes.flatMap((e) => [e.titre, e.texte]), g.erreur];
    expect(g.etapes).toHaveLength(3);
    for (const x of textes) {
      expect(x.trim().length).toBeGreaterThan(0);
      expect(x).not.toMatch(/^muscu\.geste/);
    }
  }
  for (const k of ['rec_repetitions', 'rec_secondes', 'rec_de_plus', 'rec_capture'])
    expect(t(`muscu.sx.${k}`)).not.toBe(`muscu.sx.${k}`);
  expect(t('muscu.sx.rec_de_plus')).toContain('{{n}}');
});

test('séance : vidéo suivie par l’horloge, vibration par répétition, record à partager', () => {
  const src = lire('components/menus/muscu/WorkoutScreen.js');
  expect(src).toContain('if (!cSec) horloge.current.poser(r.frac);');
  expect(src).toContain('if (!cSec) leger();');
  expect(src).toContain('pilote={clockOn && !cSec}');
  expect(src).toContain('<CarteRecord');
  expect(src).not.toContain('setFi(');
});
