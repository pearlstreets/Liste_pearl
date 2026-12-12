// Onglet Menus = les recettes seulement (Ma semaine ouverte directement, Recettes) ; l'ancien segment
// « Aujourd'hui » (suivi du jour) vit dans l'onglet Muscu.
import fs from 'fs';
import path from 'path';
import {
  SEGMENTS_MENUS,
  VOLET_MUSCU_SUIVI,
  ROUTE_MUSCU,
  ROUTE_ACHETER,
  SEGMENT_COMPARER,
  SOURCE_MENUS,
  destinationSegmentMenus,
} from '../app/onglets';

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('destinationSegmentMenus', () => {
  test('Menus ne garde que Ma semaine et Recettes', () => {
    expect(SEGMENTS_MENUS).toEqual(['week', 'discover']);
    expect(destinationSegmentMenus('week')).toEqual({ menus: 'week' });
    expect(destinationSegmentMenus('discover')).toEqual({ menus: 'discover' });
  });
  test("ancien segment 'today' : onglet Muscu, volet Aujourd'hui", () => {
    expect(destinationSegmentMenus('today')).toEqual({
      name: ROUTE_MUSCU,
      params: { volet: VOLET_MUSCU_SUIVI },
    });
    expect(VOLET_MUSCU_SUIVI).toBe('aujourdhui');
  });
  test("ancien segment 'shop' : Acheter > Comparer > Menus", () => {
    expect(destinationSegmentMenus('shop')).toEqual({
      name: ROUTE_ACHETER,
      params: { segment: SEGMENT_COMPARER, source: SOURCE_MENUS },
    });
  });
  test('segment inconnu ou absent : rien', () => {
    expect(destinationSegmentMenus('muscu')).toBe(null);
    expect(destinationSegmentMenus(undefined)).toBe(null);
    expect(destinationSegmentMenus('')).toBe(null);
  });
});

describe('MenusScreen : recettes seulement', () => {
  const src = lire('components/menus/MenusScreen.js');
  test("plus d'Accueil ni de segment Aujourd'hui monté", () => {
    expect(src).not.toMatch(/from '\.\/Accueil'/);
    expect(src).not.toMatch(/AujourdhuiScreen/);
    expect(src).not.toMatch(/TABS_FICHE|TABS_SANS_FICHE/);
    expect(src).not.toMatch(/setTab\('today'\)/);
  });
  test('Ma semaine ouverte directement', () => {
    expect(src).toMatch(/<WeekScreen[\s\S]*?\bdirecte\b/);
  });
  test("MENUS_OUVRIR_SEGMENT toujours écouté (compatibilité)", () => {
    expect(src).toMatch(/addListener\(OUVRIR_SEGMENT/);
  });
});

describe("Muscu : un seul suivi (volet Aujourd'hui) et un seul tableau (volet Progrès)", () => {
  test("plus de page plein écran « Voir tout mon suivi » ni « Tableau de suivi »", () => {
    const onglet = lire('components/menus/MuscuOnglet.js');
    expect(onglet).not.toMatch(/AujourdhuiScreen/);
    expect(onglet).not.toMatch(/TableauSuivi/);
    expect(onglet).not.toMatch(/onOpenSuivi/);
    expect(onglet).not.toMatch(/type: 'tableau'/);
    expect(onglet).toMatch(/route\.params\.volet/);
    const suivi = lire('components/menus/suivi/AujourdhuiScreen.js');
    expect(suivi).not.toMatch(/export default function AujourdhuiScreen/);
    expect(lire('components/menus/suivi/TableauSuivi.js')).not.toMatch(/export default/);
  });
  test('volet : flèches jour précédent / suivant, poids et eau d\'un jour passé', () => {
    const suivi = lire('components/menus/suivi/AujourdhuiScreen.js');
    expect(suivi).toMatch(/suivi\.jourPrecedent/);
    expect(suivi).toMatch(/suivi\.jourSuivant/);
    expect(suivi).toMatch(/jourVoisin\(/);
    expect(suivi).toMatch(/setPoids\(x, jourVu/);
    expect(suivi).toMatch(/addEau\(x, jourVu/);
  });
  test('Progrès garde les graphiques (sélecteur Jour / Semaine / Mois / Année)', () => {
    const prog = lire('components/menus/muscu/ProgressPanel.js');
    expect(prog).toMatch(/import \{ GraphiquesSuivi \} from '\.\.\/suivi\/TableauSuivi'/);
    expect(lire('components/menus/suivi/TableauSuivi.js')).toMatch(
      /const VUES = \['jour', 'semaine', 'mois', 'annee'\]/
    );
  });
  test('clé traduite dans les 13 langues', () => {
    const langues = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
    langues.forEach((l) => {
      const d = JSON.parse(lire(`locales/${l}.json`));
      const v = d.menus && d.menus.suivi && d.menus.suivi.voirToutSuivi;
      expect(typeof v).toBe('string');
      expect(v.length).toBeGreaterThan(0);
    });
  });
});
