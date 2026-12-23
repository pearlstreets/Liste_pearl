// Plugins natifs Android des grands écrans : matériel facultatif et orientation.
const fs = require('fs');
const path = require('path');

jest.mock('@expo/config-plugins', () => ({ withAndroidManifest: jest.fn(), withMainActivity: jest.fn() }));

const { ajouterAuKotlin } = require('../plugins/withOrientationGrandEcran');
const toucher = require('../plugins/withToucherNotification');
const { rendreFacultatif } = require('../plugins/withMaterielFacultatif');

// Modèle MainActivity.kt d'Expo 54 (début de la classe).
const MODELE = `package com.pearlstreets.list
import expo.modules.splashscreen.SplashScreenManager

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // setTheme(R.style.AppTheme);
    SplashScreenManager.registerOnActivity(this)
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"
}
`;
const compte = (s, t) => s.split(t).length - 1;

describe('withOrientationGrandEcran', () => {
  it("applique l'orientation à l'ouverture et au changement de configuration", () => {
    const s = ajouterAuKotlin(MODELE);
    expect(s).toContain('super.onCreate(null)\n    appliquerOrientation(resources.configuration)');
    expect(s).toContain('super.onConfigurationChanged(newConfig)\n    appliquerOrientation(newConfig)');
    expect(compte(s, 'import android.content.pm.ActivityInfo\n')).toBe(1);
    expect(compte(s, 'import android.content.res.Configuration\n')).toBe(1);
    expect(s.startsWith('package com.pearlstreets.list\n')).toBe(true);
    expect(compte(s, '{')).toBe(compte(s, '}'));
  });

  it('ne change rien au second passage', () => {
    const s = ajouterAuKotlin(MODELE);
    expect(ajouterAuKotlin(s)).toBe(s);
  });

  it('complète un onConfigurationChanged déjà posé', () => {
    const avec = MODELE.replace(
      '  override fun getMain',
      '  override fun onConfigurationChanged(c: Configuration) {\n    super.onConfigurationChanged(c)\n  }\n\n  override fun getMain'
    );
    const s = ajouterAuKotlin(avec);
    expect(compte(s, 'override fun onConfigurationChanged(')).toBe(1);
    expect(s).toContain('super.onConfigurationChanged(c)\n    appliquerOrientation(c)');
  });

  it("cohabite avec le plugin du toucher de notification, dans les deux ordres", () => {
    [
      ajouterAuKotlin(toucher.ajouterAuKotlin(MODELE)),
      toucher.ajouterAuKotlin(ajouterAuKotlin(MODELE)),
    ].forEach((s) => {
      expect(compte(s, 'override fun onNewIntent(')).toBe(1);
      expect(compte(s, 'override fun onConfigurationChanged(')).toBe(1);
      expect(compte(s, 'appliquerOrientation(resources.configuration)')).toBe(1);
      expect(compte(s, '{')).toBe(compte(s, '}'));
    });
  });

  it('modèle inattendu : erreur claire', () => {
    expect(() => ajouterAuKotlin('package a\nclass Autre {}\n')).toThrow('MainActivity introuvable');
  });
});

describe('withMaterielFacultatif', () => {
  it('pose chaque matériel une seule fois, required=false', () => {
    const m = { 'uses-feature': [{ $: { 'android:name': 'android.hardware.camera', 'android:required': 'true' } }] };
    rendreFacultatif(m);
    rendreFacultatif(m);
    const noms = m['uses-feature'].map((f) => f.$['android:name']);
    expect(new Set(noms).size).toBe(noms.length);
    expect(noms).toEqual(expect.arrayContaining(['android.hardware.touchscreen', 'android.hardware.screen.portrait', 'android.hardware.camera.autofocus', 'android.hardware.microphone', 'android.hardware.location.gps']));
    expect(m['uses-feature'].every((f) => f.$['android:required'] === 'false')).toBe(true);
  });

  it('manifeste sans uses-feature', () => {
    expect(rendreFacultatif({})['uses-feature']).toHaveLength(9);
  });

  it('les deux plugins sont déclarés dans app.json', () => {
    const { expo } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8'));
    expect(expo.plugins).toEqual(expect.arrayContaining(['./plugins/withOrientationGrandEcran', './plugins/withMaterielFacultatif']));
  });
});
