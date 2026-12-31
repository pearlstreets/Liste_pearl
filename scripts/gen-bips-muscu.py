#!/usr/bin/env python3
"""Sons de la séance Muscu (demande du 31/12) : lames de bois douces, synthèse pure, sans échantillon ni numpy.

Une seule famille, des notes qui vont ensemble (do majeur) : les bips carrés d'avant agressaient.
  bip_montee.m4a      : sol, départ de l'aller
  bip_descente.m4a    : do plus grave, départ du retour
  bip_fin.m4a         : do mi sol do égrenés, fin de la dernière répétition
  serie_validee.m4a   : mi sol
  serie_derniere.m4a  : mi sol do
  debut_repos.m4a     : sol mi do qui descendent, on souffle
  fin_repos.m4a       : do mi sol do qui montent, on y retourne

Lame de marimba : fondamentale longue, octave double (x4) et x9,2 qui s'éteignent vite, attaque 2 ms (pas de clic),
fondu de sortie, crête à -6 dBFS. Usage : python3 scripts/gen-bips-muscu.py  (macOS : AAC avec afconvert)
"""
import math
import os
import struct
import subprocess
import tempfile
import wave

SR = 44100
CRETE = 0.5  # -6 dBFS
DOSSIER = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sounds', 'muscu')


DO5, MI5, SOL5, DO6, MI6 = 523.25, 659.26, 783.99, 1046.5, 1318.5


def lame(freq, ms, force=1.0):
    """Une lame de bois : (partiel, volume, vitesse d'extinction)."""
    n = int(SR * ms / 1000)
    attaque = int(SR * 0.002)
    fondu = int(SR * 0.03)
    out = []
    for i in range(n):
        t = i / SR
        s = 0.0
        for rapport, vol, tau in ((1, 1.0, 0.2), (2, 0.12, 0.12), (3.93, 0.28, 0.045), (9.2, 0.07, 0.015)):
            s += vol * math.exp(-t / tau) * math.sin(2 * math.pi * freq * rapport * t)
        env = min(1.0, i / attaque)
        if i > n - fondu:
            env *= (n - i) / fondu
        out.append(s * env * force)
    return out


def phrase(notes, ms):
    """notes : [(début en ms, fréquence, force)] mélangées sur `ms`, crête ramenée à CRETE."""
    n = int(SR * ms / 1000)
    out = [0.0] * n
    for debut, freq, force in notes:
        d = int(SR * debut / 1000)
        for i, x in enumerate(lame(freq, ms - debut, force)):
            if d + i < n:
                out[d + i] += x
    haut = max(abs(x) for x in out)
    return [x / haut * CRETE for x in out]


def ecrire(nom, echantillons):
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, nom + '.wav')
        with wave.open(wav, 'wb') as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x)) * 32767)) for x in echantillons))
        sortie = os.path.join(DOSSIER, nom + '.m4a')
        subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', wav, sortie], check=True)
        print(sortie)


if __name__ == '__main__':
    os.makedirs(DOSSIER, exist_ok=True)
    ecrire('bip_montee', phrase([(0, SOL5, 1)], 320))
    ecrire('bip_descente', phrase([(0, DO5, 1)], 320))
    ecrire('bip_fin', phrase([(0, DO5, 0.8), (80, MI5, 0.85), (160, SOL5, 0.9), (240, DO6, 1)], 900))
    ecrire('serie_validee', phrase([(0, MI5, 0.9), (90, SOL5, 1)], 480))
    ecrire('serie_derniere', phrase([(0, MI5, 0.85), (90, SOL5, 0.9), (180, DO6, 1)], 640))
    ecrire('debut_repos', phrase([(0, SOL5, 1), (180, MI5, 0.9), (360, DO5, 0.9)], 1000))
    ecrire('fin_repos', phrase([(0, DO5, 0.8), (130, MI5, 0.85), (260, SOL5, 0.9), (390, DO6, 1), (390, MI6, 0.4)], 1220))
