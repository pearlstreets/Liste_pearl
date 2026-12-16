#!/usr/bin/env python3
"""Bips « sport » du lecteur de séance Muscu (demande du 16/12), synthèse pure, sans échantillon ni numpy.

  bip_montee.m4a   : aigu ~1320 Hz, 120 ms (départ de l'aller, ex-« un »)
  bip_descente.m4a : grave ~880 Hz, 120 ms (départ du retour, ex-« deux »)
  bip_fin.m4a      : triple bip aigu ~1760 Hz, 3 x 100 ms espacés de 150 ms (fin de la dernière répétition)

Carré adouci : seulement les premières harmoniques impaires (pas d'aliasing ni de son agressif), attaque 5 ms,
décroissance exponentielle, petit fondu de sortie (pas de clic), crête à -6 dBFS (pas de saturation).
Usage : python3 scripts/gen-bips-muscu.py  (macOS : convertit en AAC avec afconvert)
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


def bip(freq, ms):
    n = int(SR * ms / 1000)
    attaque = int(SR * 0.005)
    fondu = int(SR * 0.004)
    harm = [h for h in (1, 3, 5, 7) if h * freq < SR / 2 * 0.9]
    norme = sum(1.0 / h for h in harm)
    out = []
    for i in range(n):
        t = i / SR
        s = sum(math.sin(2 * math.pi * h * freq * t) / h for h in harm) / norme
        env = min(1.0, i / attaque) * math.exp(-t / (ms / 1000 / 2.2))
        if i > n - fondu:
            env *= (n - i) / fondu
        out.append(s * env * CRETE)
    return out


def silence(ms):
    return [0.0] * int(SR * ms / 1000)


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
    ecrire('bip_montee', bip(1320, 120))
    ecrire('bip_descente', bip(880, 120))
    fin = []
    for k in range(3):
        fin += bip(1760, 100)
        if k < 2:
            fin += silence(50)  # départs espacés de 150 ms
    ecrire('bip_fin', fin + silence(20))
