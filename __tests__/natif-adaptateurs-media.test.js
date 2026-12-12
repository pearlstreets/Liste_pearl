// Adaptateurs de lib/natif : module natif présent (simulé), absent du binaire, ou qui lève une erreur.
// Absent = aucun effet et aucune exception (ancien binaire qui recevrait ce code par mise à jour OTA).

function charger(chemin, { natifs = [], paquets = {}, os = 'ios', coreAbsent = false } = {}) {
  jest.resetModules();
  if (coreAbsent)
    jest.doMock('expo-modules-core', () => {
      throw new Error('absent');
    });
  else
    jest.doMock('expo-modules-core', () => ({
      requireOptionalNativeModule: (nom) => (natifs.includes(nom) ? {} : null),
    }));
  jest.doMock('react-native', () => ({ Platform: { OS: os } }));
  for (const [nom, fab] of Object.entries(paquets)) jest.doMock(nom, fab, { virtual: false });
  return require(chemin);
}

describe('chargerNatif', () => {
  test('présent, absent, chargement qui lève', () => {
    const { chargerNatif } = charger('../lib/natif/charger', { natifs: ['X'] });
    expect(chargerNatif('X', () => ({ a: 1 }))).toEqual({ a: 1 });
    expect(chargerNatif('Y', () => ({ a: 1 }))).toBeNull();
    expect(
      chargerNatif('X', () => {
        throw new Error('boum');
      })
    ).toBeNull();
    const c2 = charger('../lib/natif/charger', { coreAbsent: true });
    expect(c2.chargerNatif('X', () => ({}))).toBeNull();
  });
});

describe('caméra', () => {
  test('absente : bouton caché, autorisation indisponible', async () => {
    const cam = charger('../lib/natif/camera', {
      paquets: { 'expo-camera': () => ({ CameraView: () => null }) },
    });
    expect(cam.cameraDisponible()).toBe(false);
    expect(cam.vueCamera()).toBeNull();
    expect(await cam.autoriserCamera()).toBe('indisponible');
  });
  test('présente : vue et autorisation', async () => {
    const req = jest.fn(async () => ({ granted: true }));
    const Vue = () => null;
    const cam = charger('../lib/natif/camera', {
      natifs: ['ExpoCamera'],
      paquets: {
        'expo-camera': () => ({ CameraView: Vue, Camera: { requestCameraPermissionsAsync: req } }),
      },
    });
    expect(cam.cameraDisponible()).toBe(true);
    expect(cam.vueCamera()).toBe(Vue);
    expect(await cam.autoriserCamera()).toBe('ok');
    req.mockResolvedValueOnce({ granted: false, status: 'denied' });
    expect(await cam.autoriserCamera()).toBe('refus');
    req.mockRejectedValueOnce(new Error('x'));
    expect(await cam.autoriserCamera()).toBe('indisponible');
  });
});

describe('dictée', () => {
  const simule = () => {
    const ecoutes = {};
    const M = {
      isRecognitionAvailable: jest.fn(() => true),
      requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
      start: jest.fn(),
      stop: jest.fn(() => ecoutes.end && ecoutes.end()),
      abort: jest.fn(),
      addListener: jest.fn((nom, fn) => {
        ecoutes[nom] = fn;
        return { remove: jest.fn(() => delete ecoutes[nom]) };
      }),
    };
    return { M, ecoutes };
  };
  test('absente : indisponible, arrêter sans effet', async () => {
    const d = charger('../lib/natif/dictee', {
      paquets: { 'expo-speech-recognition': () => ({}) },
    });
    expect(d.dicteeDisponible()).toBe(false);
    expect(await d.demarrerDictee({ lang: 'fr' })).toBe('indisponible');
    expect(() => d.arreterDictee()).not.toThrow();
    expect(() => d.annulerDictee()).not.toThrow();
  });
  test('présente : texte partiel, final, fin', async () => {
    const { M, ecoutes } = simule();
    const d = charger('../lib/natif/dictee', {
      natifs: ['ExpoSpeechRecognition'],
      paquets: { 'expo-speech-recognition': () => ({ ExpoSpeechRecognitionModule: M }) },
    });
    const onPartiel = jest.fn();
    const onFinal = jest.fn();
    const onFin = jest.fn();
    expect(await d.demarrerDictee({ lang: 'fr', onPartiel, onFinal, onFin })).toBe('ok');
    expect(M.start).toHaveBeenCalledWith(
      expect.objectContaining({ lang: 'fr-FR', interimResults: true })
    );
    ecoutes.result({ isFinal: false, results: [{ transcript: '2 pommes' }] });
    ecoutes.result({ isFinal: true, results: [{ transcript: '2 pommes et du lait' }] });
    expect(onPartiel).toHaveBeenCalledWith('2 pommes');
    expect(onFinal).toHaveBeenCalledWith('2 pommes et du lait');
    d.arreterDictee();
    expect(onFin).toHaveBeenCalledTimes(1);
    expect(Object.keys(ecoutes)).toHaveLength(0);
  });
  test('refus du micro, service absent', async () => {
    const { M } = simule();
    M.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    const d = charger('../lib/natif/dictee', {
      natifs: ['ExpoSpeechRecognition'],
      paquets: { 'expo-speech-recognition': () => ({ ExpoSpeechRecognitionModule: M }) },
    });
    expect(await d.demarrerDictee({ lang: 'fr' })).toBe('refus');
    M.isRecognitionAvailable.mockReturnValue(false);
    expect(d.dicteeDisponible()).toBe(false);
    expect(await d.demarrerDictee({ lang: 'fr' })).toBe('indisponible');
  });
});

describe('voix', () => {
  test('absente : rien lu', () => {
    const v = charger('../lib/natif/voix', {
      paquets: { 'expo-speech': () => ({ speak: jest.fn() }) },
    });
    expect(v.voixDisponible()).toBe(false);
    expect(v.lireAVoixHaute('Étape 1', 'fr')).toBe(false);
    expect(() => v.arreterVoix()).not.toThrow();
  });
  test('présente : lit dans la langue de l’app, arrête la lecture précédente', () => {
    const speak = jest.fn();
    const stop = jest.fn();
    const v = charger('../lib/natif/voix', {
      natifs: ['ExpoSpeech'],
      paquets: { 'expo-speech': () => ({ speak, stop }) },
    });
    expect(v.voixDisponible()).toBe(true);
    expect(v.lireAVoixHaute('  Coupez   les oignons ', 'ja')).toBe(true);
    expect(stop).toHaveBeenCalled();
    expect(speak).toHaveBeenCalledWith(
      'Coupez les oignons',
      expect.objectContaining({ language: 'ja-JP' })
    );
    expect(v.lireAVoixHaute('', 'fr')).toBe(false);
    speak.mockImplementationOnce(() => {
      throw new Error('x');
    });
    expect(v.lireAVoixHaute('a', 'fr')).toBe(false);
  });
});

describe('partage entrant', () => {
  test('absent : crochet sans partage', () => {
    const p = charger('../lib/natif/partageEntrant', {
      paquets: { 'expo-share-intent': () => ({ useShareIntent: jest.fn() }) },
    });
    expect(p.partageDisponible()).toBe(false);
    expect(p.utiliserPartageEntrant().hasShareIntent).toBe(false);
    expect(() => p.utiliserPartageEntrant().resetShareIntent()).not.toThrow();
  });
  test('présent : crochet du module', () => {
    const useShareIntent = jest.fn(() => ({ hasShareIntent: true, shareIntent: { text: 'x' } }));
    const p = charger('../lib/natif/partageEntrant', {
      natifs: ['ExpoShareIntentModule'],
      paquets: { 'expo-share-intent': () => ({ useShareIntent }) },
    });
    expect(p.partageDisponible()).toBe(true);
    expect(p.utiliserPartageEntrant().hasShareIntent).toBe(true);
    expect(useShareIntent).toHaveBeenCalledWith(
      expect.objectContaining({ resetOnBackground: true })
    );
  });
});

describe('calendrier', () => {
  const memoire = () => {
    const m = new Map();
    return {
      getItem: jest.fn(async (k) => (m.has(k) ? m.get(k) : null)),
      setItem: jest.fn(async (k, v) => m.set(k, v)),
      m,
    };
  };
  const evt = (cle, h) => ({
    cle,
    titre: `Repas ${cle}`,
    notes: '',
    debut: new Date(2026, 11, 14, h),
    fin: new Date(2026, 11, 14, h + 1),
  });
  const simule = () => {
    let n = 0;
    const evenements = new Map();
    const C = {
      EntityTypes: { EVENT: 'event' },
      CalendarAccessLevel: { OWNER: 'owner' },
      requestCalendarPermissionsAsync: jest.fn(async () => ({ granted: true })),
      getCalendarsAsync: jest.fn(async () => (C._cal ? [C._cal] : [])),
      getDefaultCalendarAsync: jest.fn(async () => ({ source: { id: 'src', type: 'caldav' } })),
      createCalendarAsync: jest.fn(async (d) => {
        C._cal = { id: 'cal1', title: d.title, allowsModifications: true };
        return 'cal1';
      }),
      createEventAsync: jest.fn(async (cal, d) => {
        const id = `ev${++n}`;
        evenements.set(id, d);
        return id;
      }),
      updateEventAsync: jest.fn(async (id, d) => {
        if (!evenements.has(id)) throw new Error('introuvable');
        evenements.set(id, d);
      }),
      deleteEventAsync: jest.fn(async (id) => evenements.delete(id)),
      evenements,
    };
    return C;
  };

  test('absent : indisponible, aucune écriture', async () => {
    const st = memoire();
    const c = charger('../lib/natif/calendrier', {
      paquets: { 'expo-calendar': () => ({ createEventAsync: jest.fn() }) },
    });
    expect(c.calendrierDisponible()).toBe(false);
    expect(
      await c.ajouterSemaineAuCalendrier({
        evenements: [evt('a', 12)],
        weekStart: '2026-12-14',
        stockage: st,
      })
    ).toEqual({ statut: 'indisponible' });
    expect(st.setItem).not.toHaveBeenCalled();
  });

  test('refus de l’accès', async () => {
    const C = simule();
    C.requestCalendarPermissionsAsync.mockResolvedValueOnce({ granted: false, status: 'denied' });
    const c = charger('../lib/natif/calendrier', {
      natifs: ['ExpoCalendar'],
      paquets: { 'expo-calendar': () => C },
    });
    expect(
      (
        await c.ajouterSemaineAuCalendrier({
          evenements: [evt('a', 12)],
          weekStart: '2026-12-14',
          stockage: memoire(),
        })
      ).statut
    ).toBe('refus');
  });

  test('crée le calendrier « Pearl List », puis met à jour sans doublon', async () => {
    const C = simule();
    const st = memoire();
    const c = charger('../lib/natif/calendrier', {
      natifs: ['ExpoCalendar'],
      paquets: { 'expo-calendar': () => C },
    });
    const w = '2026-12-14';
    const r1 = await c.ajouterSemaineAuCalendrier({
      evenements: [evt(`${w}|0-midi`, 12), evt(`${w}|0-soir`, 19)],
      weekStart: w,
      stockage: st,
    });
    expect(r1).toEqual({ statut: 'ok', crees: 2, majs: 0, supprimes: 0 });
    expect(C.createCalendarAsync).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Pearl List', sourceId: 'src' })
    );
    // Refait : le midi est mis à jour, le soir (retiré du plan) supprimé, un nouveau repas créé.
    const r2 = await c.ajouterSemaineAuCalendrier({
      evenements: [evt(`${w}|0-midi`, 13), evt(`${w}|1-midi`, 12)],
      weekStart: w,
      stockage: st,
    });
    expect(r2).toEqual({ statut: 'ok', crees: 1, majs: 1, supprimes: 1 });
    expect(C.createCalendarAsync).toHaveBeenCalledTimes(1);
    expect(C.evenements.size).toBe(2);
    // Événement effacé à la main : reposé au lieu d'échouer.
    C.evenements.delete('ev1');
    const r3 = await c.ajouterSemaineAuCalendrier({
      evenements: [evt(`${w}|0-midi`, 13), evt(`${w}|1-midi`, 12)],
      weekStart: w,
      stockage: st,
    });
    expect(r3).toEqual({ statut: 'ok', crees: 1, majs: 1, supprimes: 0 });
    expect(C.evenements.size).toBe(2);
  });

  test('Android : source locale', async () => {
    const C = simule();
    const c = charger('../lib/natif/calendrier', {
      os: 'android',
      natifs: ['ExpoCalendar'],
      paquets: { 'expo-calendar': () => C },
    });
    await c.ajouterSemaineAuCalendrier({
      evenements: [evt('2026-12-14|0-midi', 12)],
      weekStart: '2026-12-14',
      stockage: memoire(),
    });
    expect(C.createCalendarAsync).toHaveBeenCalledWith(
      expect.objectContaining({ source: expect.objectContaining({ isLocalAccount: true }) })
    );
  });
});
