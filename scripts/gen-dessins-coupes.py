#!/usr/bin/env python3
"""Dessins des aliments coupés (mode cuisine) : assets/menus/coupes/<forme>-<calque>.webp

Chaque forme = 3 calques blancs transparents, 280 x 224 px, que l'app teinte et superpose dans l'ordre
cote (dessous), dessus, clair. Toutes les nuances viennent du mélange de ces trois couleurs.

  python3 scripts/gen-dessins-coupes.py                    écrit les calques
  python3 scripts/gen-dessins-coupes.py --planche x.png    écrit aussi la planche de contrôle

Repère de dessin : 70 x 56 (comme les maquettes). Dépendances : numpy, opencv, Pillow.
"""
import io
import math
import os
import random
import re
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

L, H = 70, 56
ECH, SUR = 4, 4  # 4 px par unité, dessin 4 fois plus grand puis réduit
E = ECH * SUR
SORTIE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'menus', 'coupes')
CALQUES = ('cote', 'dessus', 'clair')
POIDS_MAX = 6 * 1024

# Couleurs (part de cote, dessus, clair)
COTE, DESSUS, CLAIR = (1, 0, 0), (0, 1, 0), (0, 0, 1)
TRAIT = (0.9, 0.1, 0)
OMBRE = (0.4, 0.6, 0)
REFLET = (0, 0.45, 0.55)


# ---------- toile ----------
class Toile:
    def __init__(self):
        self.f = np.zeros((3, H * E, L * E), np.float32)

    def masque(self, *polys):
        m = np.zeros((H * E, L * E), np.uint8)
        for p in polys:
            cv2.fillPoly(m, [np.round(np.asarray(p) * E * 16).astype(np.int32)], 1, cv2.LINE_8, 4)
        return m

    def peindre(self, m, c):
        self.f = np.where(m[None] > 0, np.array(c, np.float32)[:, None, None], self.f)

    def poly(self, p, c, dans=None):
        m = self.masque(p)
        if dans is not None:
            m = m & dans
        self.peindre(m, c)

    def trait(self, p, c, e, ferme=False, dans=None):
        m = np.zeros((H * E, L * E), np.uint8)
        pts = np.round(np.asarray(p) * E * 16).astype(np.int32)
        cv2.polylines(m, [pts], ferme, 1, max(1, round(e * E)), cv2.LINE_8, 4)
        if dans is not None:
            m = m & dans
        self.peindre(m, c)

    def detacher(self, *polys, jeu=1.0):
        """Efface un liseré autour d'un morceau : deux morceaux qui se touchent restent distincts."""
        m = self.masque(*polys)
        k = 2 * round(jeu * E) + 1
        self.peindre(cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))), (0, 0, 0))
        return m

    def calques(self):
        f = np.stack([cv2.resize(x, (L * ECH, H * ECH), interpolation=cv2.INTER_AREA) for x in self.f])
        c, d, l = f
        eps = 1e-3
        ad = np.where(1 - l > eps, d / np.maximum(1 - l, eps), 1)
        reste = (1 - l) * (1 - ad)
        ac = np.where(reste > eps, c / np.maximum(reste, eps), 1)
        return [np.clip(x, 0, 1) for x in (ac, ad, l)]


# ---------- outils de forme ----------
def ell(x, y, rx, ry, a=0, t0=0, t1=360, n=90):
    t = np.radians(np.linspace(t0, t1, n))
    return tourne(np.stack([rx * np.cos(t), ry * np.sin(t)], 1), a) + (x, y)


def tourne(p, a):
    a = math.radians(a)
    return np.asarray(p, float) @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])


def lisse(p, n=12, ferme=True):
    """Courbe passant par les points (Catmull-Rom)."""
    p = np.asarray(p, float)
    k = len(p)
    q = []
    for i in range(k if ferme else k - 1):
        g = (lambda j: p[j % k]) if ferme else (lambda j: p[min(max(j, 0), k - 1)])
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for t in np.linspace(0, 1, n, endpoint=False):
            q.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    if not ferme:
        q.append(p[-1])
    return np.array(q)


def ruban(axe, larg):
    """Ruban le long d'une ligne ; larg(t) = demi-largeur."""
    axe = np.asarray(axe, float)
    d = np.gradient(axe, axis=0)
    n = np.stack([-d[:, 1], d[:, 0]], 1) / (np.linalg.norm(d, axis=1)[:, None] + 1e-9)
    w = np.array([larg(t) for t in np.linspace(0, 1, len(axe))])[:, None]
    return np.concatenate([axe + n * w, (axe - n * w)[::-1]])


def arrondi(p, r=1.0, n=5):
    """Polygone aux coins adoucis."""
    p = np.asarray(p, float)
    q = []
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]
        u, v = a - b, c - b
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        s, e = b + u / lu * min(r, lu / 2.2), b + v / lv * min(r, lv / 2.2)
        for t in np.linspace(0, 1, n):
            q.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e)
    return np.array(q)


# ---------- les formes ----------
def rondelles(T):
    for x, y, r in ((19, 16, 14.5), (52, 17, 13.5), (35, 37, 16)):
        ry, ep = r * 0.64, 5
        haut, bas = ell(x, y, r, ry), ell(x, y + ep, r, ry)
        corps = np.concatenate([ell(x, y, r, ry, 0, 180, 360), ell(x, y + ep, r, ry, 0, 0, 180)])
        T.detacher(corps)
        T.poly(corps, COTE)
        T.poly(ell(x, y, r - 0.9, ry - 0.8), DESSUS)
        T.poly(ell(x, y, r * 0.5, ry * 0.5), CLAIR)
        for a in range(0, 360, 45):
            u = np.array([math.cos(math.radians(a + 20)), math.sin(math.radians(a + 20))])
            T.trait([(x, y) + u * (r * 0.6, ry * 0.6), (x, y) + u * (r * 0.76, ry * 0.76)], REFLET, 0.9)


def demi_rondelles(T):
    for x, y, r, a in ((18.5, 7.5, 15, -8), (52, 9, 14, 9), (35, 31.5, 16.5, -3)):
        def D(r, dy=0, k=1.0):
            p = ell(0, 0, r, r * k, 0, 0, 180)
            return tourne(p, a) + (x, y + dy)
        dos = np.concatenate([D(r), D(r, 4.2)])
        T.detacher(cv2.convexHull(dos.astype(np.float32))[:, 0])
        T.poly(cv2.convexHull(dos.astype(np.float32))[:, 0], COTE)
        T.poly(tourne(ell(0, 0.9, r - 1.6, r - 2.4, 0, 0, 180), a) + (x, y), DESSUS)
        T.poly(tourne(ell(0, 0.9, r * 0.55, r * 0.5, 0, 0, 180), a) + (x, y), CLAIR)
        for g in (35, 63, 90, 117, 145):
            c = tourne([(r * 0.68 * math.cos(math.radians(g)), 0.9 + r * 0.63 * math.sin(math.radians(g)))], a)[0]
            T.poly(ell(x + c[0], y + c[1], 1.45, 0.75, a + g), OMBRE)


def cube(T, x, y, s, k=0.52):
    """Cube vu d'en haut ; (x, y) = centre du dessus."""
    h = s * k
    A, B, C, D = (x - s, y), (x, y - h), (x + s, y), (x, y + h)
    b = s * 1.02
    sil = arrondi([A, B, C, (x + s, y + b), (x, y + h + b), (x - s, y + b)], s * 0.12)
    m = T.detacher(sil)
    T.peindre(m, COTE)
    T.poly([A, D, (x, y + h + b), (x - s, y + b)], (0.55, 0.45, 0), m)
    T.poly([A, B, C, D], DESSUS, m)
    T.trait([A, D, C], REFLET, 0.7, dans=m)
    T.trait([D, (x, y + h + b)], (0.75, 0.25, 0), 0.5, dans=m)
    T.trait(sil, TRAIT, 1.1, True, m)


def des(T):
    for x, y in ((22, 11), (46, 11.5), (11, 25), (34.5, 24), (58, 26), (23, 38.5), (46.5, 39)):
        cube(T, x, y, 8.6)


def des_gros(T):
    for x, y in ((18.5, 11.5), (51.5, 11.5), (35, 29.5)):
        cube(T, x, y, 14)


def lamelles(T):
    # fins croissants couchés côte à côte, effilés aux deux bouts, comme un oignon émincé
    for x, y, lg, a, c, e in (
        (55, 26, 20, 19, 9, 3.0), (45, 29, 23, 8, 10, 3.2), (34.5, 26.5, 23.5, 16, 10.5, 3.3),
        (23.5, 29, 23, 7, 10, 3.2), (12, 27, 20, 14, 9, 3.0),
    ):
        t = np.linspace(-1, 1, 60)
        axe = tourne(np.stack([-c * (1 - t * t) + c / 2, t * lg], 1), a) + (x, y)
        forme = ruban(axe, lambda u: 0.35 + (e - 0.35) * math.sin(math.pi * u) ** 0.75)
        ep = np.array([1.9, 0.7])
        m = T.detacher(*[forme + ep * k for k in np.linspace(0, 1, 6)], jeu=0.8)
        T.peindre(m, COTE)
        d = T.masque(forme)
        T.peindre(d, DESSUS)
        T.trait(axe[10:-10] + (-0.7, 0), CLAIR, 1.4, dans=d)
        T.trait(axe[8:-8] + (1.1, 0), OMBRE, 0.6, dans=d)
        T.trait(forme, TRAIT, 1.2, True, d)


def baton(T, x0, y0, x1, y1, w=6.0, ep=4.0):
    p, q = np.array([x0, y0], float), np.array([x1, y1], float)
    u = (q - p) / np.linalg.norm(q - p)
    n = np.array([-u[1], u[0]])
    if n[1] < 0:
        n = -n
    haut = [p, q, q + n * w, p + n * w]
    bas = [p + n * w, q + n * w, q + n * w + (0, ep), p + n * w + (0, ep)]
    bout = [q, q + n * w, q + n * w + (0, ep), q + (0, ep)] if u[0] > 0 else [p, p + n * w, p + n * w + (0, ep), p + (0, ep)]
    sil = cv2.convexHull(np.array(haut + bas + bout, np.float32))[:, 0]
    m = T.detacher(sil)
    T.poly(bas, COTE)
    T.poly(bout, (0.65, 0.35, 0))
    T.poly(haut, DESSUS)
    T.trait([p + n * w * 0.35 + u * 3, q + n * w * 0.35 - u * 3], REFLET, 1.1)
    T.trait(sil, TRAIT, 1.2, True, m)


def batonnets(T):
    baton(T, 8, 9, 54, 4)
    baton(T, 5, 26, 50, 15)
    baton(T, 14, 41, 63, 32)
    baton(T, 25, 7, 58, 38)


def quartiers(T):
    # quartier posé sur sa peau : deux faces coupées qui se rejoignent sur l'arête, pointes fines
    for x, y, r, a in ((19, 15, 17, -38), (51, 16, 17, 34), (35, 38, 19, -3)):
        def P(bas, haut):
            t = np.linspace(-1, 1, 60)
            c = np.stack([t * r, bas * r * (1 - t * t) ** 0.62], 1)
            d = np.stack([t * r, haut * r * (1 - t * t) ** 0.8], 1)[::-1]
            return tourne(np.concatenate([c, d]), a) + (x, y)
        sil = P(0.8, -0.42)
        m = T.detacher(sil)
        T.peindre(m, COTE)
        T.poly(P(0.52, -0.42), DESSUS, m)
        T.poly(P(0.04, -0.42), CLAIR, m)
        for s in (-1, 0, 1):
            g = tourne([(s * r * 0.36, r * (0.29 - 0.07 * abs(s)))], a)[0]
            T.poly(ell(x + g[0], y + g[1], 1.9, 0.95, a - s * 14), OMBRE, m)
        T.trait(sil, TRAIT, 1.4, True, m)


def morceaux(T):
    blocs = (
        ((4, 13), (12, 4), (25, 5), (31, 13), (24, 21), (10, 21)),
        ((39, 12), (47, 4), (60, 6), (66, 15), (57, 22), (44, 21)),
        ((17, 34), (26, 26), (43, 25), (52, 33), (43, 42), (25, 43)),
    )
    for i, b in enumerate(blocs):
        ep = 8.5
        b = np.array(b, float)
        haut = arrondi(b, 3.4)
        sil = cv2.convexHull(np.concatenate([haut, haut + (0, ep)]).astype(np.float32))[:, 0]
        m = T.detacher(sil)
        T.peindre(m, COTE)
        T.poly([b[5], b[4], b[4] + (0, 20), b[5] + (0, 20)], (0.8, 0.2, 0), m)
        T.poly(haut, DESSUS)
        dans = T.masque(haut)
        x, y = b[:, 0].mean(), b[:, 1].mean()
        v = 1 if i % 2 else -1
        T.trait(lisse([(x - 8, y - 2 * v), (x - 3, y + 0.5), (x + 3, y - 2), (x + 8, y + v)], ferme=False), CLAIR, 1.5, dans=dans)
        T.trait(lisse([(x - 4, y + 4.4), (x, y + 3.4), (x + 5, y + 4.6)], ferme=False), CLAIR, 1.2, dans=dans)
        T.trait(sil, TRAIT, 1.0, True, m)


def tranches(T):
    # tranches dressées qui se chevauchent, comme tombées sous le couteau
    for i in range(5):
        x, y = 53 - i * 9.2, 27.5
        rx, ry, a = 11.5, 21.5, 9
        face, dos = ell(x, y, rx, ry, a), ell(x + 3.6, y - 0.4, rx, ry, a)
        sil = cv2.convexHull(np.concatenate([face, dos]).astype(np.float32))[:, 0]
        m = T.detacher(sil, jeu=0.8)
        T.peindre(m, COTE)
        T.poly(ell(x, y, rx - 0.9, ry - 0.9, a), DESSUS, m)
        if i == 4:
            T.poly(ell(x, y, rx * 0.52, ry * 0.58, a), CLAIR, m)


def fleurettes(T):
    def pied(*polys):
        T.detacher(*polys)
        m = T.masque(*polys)
        T.peindre(m, TRAIT)
        k = 2 * round(0.75 * E) + 1
        T.peindre(cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))), CLAIR)

    def tete(x, y, k, boules):
        cs = [ell(x + a * k, y + b * k, r * k, r * k) for a, b, r in boules]
        T.detacher(*cs, jeu=0.6)
        for c, (a, b, r) in zip(cs, boules):
            m = T.masque(c)
            T.peindre(m, COTE)
            T.poly(ell(x + a * k - 0.25 * k, y + b * k - 0.4 * k, (r - 0.75) * k, (r - 0.75) * k), DESSUS, m)
            for g, d in ((0, 0), (2.1, 0.62), (4.0, 0.62), (5.4, 0.66)):
                T.poly(ell(x + a * k + d * r * k * math.cos(g + a) * 0.8, y + b * k + d * r * k * math.sin(g + a) * 0.8, 0.8 * k, 0.65 * k), OMBRE, m)

    B = ((-6, -5, 6), (5.5, -5.5, 6), (0, -8.5, 6), (-12, 1.5, 5.8), (12, 1.5, 5.8), (-5.5, 3, 6), (6, 3, 6), (0, -1.5, 6))
    for x, y, k in ((23, 18, 1.12), (54, 27, 0.78)):
        def S(p):
            return np.asarray(p) * k + (x, y)
        branches = [S(ruban(np.linspace((g * 1, 18), (g * 11, 5), 20), lambda t: 2.7)) for g in (-1, 1)]
        pied(S(lisse([(-4, 4), (-4.4, 14), (-5.8, 24), (0, 25.6), (5.8, 24), (4.4, 14), (4, 4)])), *branches)
        tete(x, y, k, B)


def hache(T):
    # petit tas de grains irréguliers semés sans alignement, quelques grains tombés autour
    al = random.Random(7)
    pts = []
    for _ in range(6000):
        x, y = al.uniform(5, 65), al.uniform(10, 47)
        if ((x - 35) / 30) ** 2 + ((47 - y) / 36) ** 2 < 1 and all((x - a) ** 2 + (1.25 * (y - b)) ** 2 > 32 for a, b, _r in pts):
            pts.append((x, y, al.uniform(3.4, 5.0)))
    pts += [(4.5, 51, 2.6), (20, 52, 2.4), (49, 52.2, 2.5), (66, 50.5, 2.7)]
    for x, y, r in sorted(pts, key=lambda q: q[1]):
        a0, k = al.uniform(0, 360), al.choice((3, 4, 5, 5))
        haut = arrondi([(x + r * al.uniform(0.8, 1.2) * math.cos(math.radians(a0 + 360 * j / k)), y + r * 0.76 * al.uniform(0.8, 1.2) * math.sin(math.radians(a0 + 360 * j / k))) for j in range(k)], 1.5)
        sil = cv2.convexHull(np.concatenate([haut, haut + (0, 2)]).astype(np.float32))[:, 0]
        m = T.detacher(sil, jeu=0.5)
        T.peindre(m, COTE)
        d = T.masque(haut)
        T.peindre(d, DESSUS)
        T.trait(haut, TRAIT, 1.2, True, d)
        T.poly(ell(x - r * 0.12, y - r * 0.1, r * 0.34, r * 0.2, -20), CLAIR, d)


def rape(T):
    # filaments fins et courbes, en tas
    al = random.Random(5)
    n = 19
    for i in range(n):
        t = i / (n - 1)
        y = 13 + 34 * t
        demi = 7 + 20 * min(1, t * 1.5)
        x = 35 + al.uniform(-demi, demi) * 0.72
        lg, a, b = al.uniform(10, 14), al.uniform(-40, 40), al.uniform(2.5, 5) * al.choice((-1, 1))
        axe = tourne(lisse([(-lg, b * 0.4), (-lg * 0.35, -b * 0.6), (lg * 0.35, b * 0.5), (lg, -b * 0.7)], ferme=False), a) + (x, y)
        axe[:, 0] = np.clip(axe[:, 0], 3, 67)
        axe[:, 1] = np.clip(axe[:, 1], 3, 53)
        f = ruban(axe, lambda t: 2.1 - 0.5 * abs(2 * t - 1) ** 3)
        m = T.detacher(f, jeu=0.35)
        T.peindre(m, TRAIT)
        T.poly(ruban(axe + (-0.05, -0.3), lambda t: 1.35 - 0.5 * abs(2 * t - 1) ** 3), DESSUS if i % 3 else REFLET, m)


def ecrase(T):
    # purée étalée aux bords grumeleux, marquée par les dents de la fourchette
    boules = ((12, 36, 9), (18, 25, 9), (29, 17, 9.5), (42, 15, 9.5), (53, 22, 9.5), (59, 33, 9), (53, 41, 8), (41, 43, 8.5), (28, 44, 8), (17, 41, 7.5), (35, 30, 16))
    cs = [ell(x, y, r, r * 0.86) for x, y, r in boules]
    m = T.masque(*cs)
    T.detacher(*cs)
    T.peindre(T.masque(*[c + (0, 3.4) for c in cs], *[c + (0, 1.7) for c in cs]), COTE)
    T.peindre(m, TRAIT)
    k = 2 * round(0.6 * E) + 1
    dans = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    T.peindre(dans, DESSUS)
    for i in range(4):
        d = np.array([i * 7.6, i * 3.0])
        axe = lisse([d + (12.5, 37), d + (15.5, 29), d + (21, 22.5), d + (28.5, 17)], ferme=False)
        T.poly(ruban(axe, lambda t: 0.5 + 1.5 * math.sin(math.pi * t) ** 0.4), (0.7, 0.3, 0), dans)
        T.poly(ruban(axe + (2.6, 0.9), lambda t: 0.3 + 0.9 * math.sin(math.pi * t) ** 0.4), CLAIR, dans)
    for x, y, r in ((5.5, 49, 2.2), (64.5, 48, 2.6), (57.5, 52.3, 1.7)):
        T.poly(ell(x, y, r, r * 0.85), COTE)
        T.poly(ell(x - 0.1, y - 0.4, r * 0.7, r * 0.5), DESSUS)


def moitie(T):
    # l'aliment coupé en deux : une moitié de dos, l'autre face coupée devant
    d = ell(48, 24, 19, 20.5, 14)
    m = T.detacher(d)
    T.peindre(m, COTE)
    T.trait(ell(47, 23, 13.5, 15, 14, 268, 330), OMBRE, 2.2, dans=m)
    f = ell(24, 30, 20.5, 22.5, -12)
    e = ell(26.2, 31, 20.5, 22.5, -12)
    sil = cv2.convexHull(np.concatenate([f, e]).astype(np.float32))[:, 0]
    m = T.detacher(sil, jeu=1.3)
    T.peindre(m, COTE)
    T.poly(ell(24, 30, 18.9, 20.9, -12), DESSUS, m)
    T.poly(ell(24, 30, 10.5, 12.5, -12), CLAIR, m)
    T.trait(ell(24, 30, 10.5, 12.5, -12), OMBRE, 0.8, True, m)


FORMES = {
    'rondelles': rondelles, 'demi-rondelles': demi_rondelles, 'des': des, 'des-gros': des_gros,
    'lamelles': lamelles, 'batonnets': batonnets, 'quartiers': quartiers, 'morceaux': morceaux,
    'tranches': tranches, 'fleurettes': fleurettes, 'hache': hache, 'rape': rape, 'ecrase': ecrase,
    'moitie': moitie,
}


def dessiner(nom):
    T = Toile()
    FORMES[nom](T)
    return T.calques()


def webp(a):
    im = np.full((H * ECH, L * ECH, 4), 255, np.uint8)
    im[..., 3] = np.round(a * 17) * 15  # 18 niveaux : invisible à l'œil, fichiers bien plus légers
    b = io.BytesIO()
    Image.fromarray(im).save(b, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    return b.getvalue()


# ---------- planche de contrôle ----------
ALIMENTS = {'carotte': 'carotte', 'courgette': 'courgette', 'navet': 'navet', 'oignon': 'oignon', 'ail': 'ail', 'tomate': 'tomate', 'viande': 'boeuf-bourguignon'}
COUPES_JS = os.path.join(SORTIE, '..', '..', '..', 'lib', 'menus', 'coupes.js')


def teintes(cle):
    """Couleurs de l'app (lib/menus/coupes.js), ajustées comme teintesDe de DessinCoupe.js : cote, dessus, clair."""
    js = open(COUPES_JS, encoding='utf8').read()
    m = re.search(r"^  '?" + cle + r"'?: '(#\w{6}) (#\w{6}) (#\w{6})'", js, re.M) or re.search(r"^const BOEUF = '(#\w{6}) (#\w{6}) (#\w{6})'", js, re.M)
    d, c, l = (rgb(h) for h in m.groups())
    clarte = lambda x: float(x @ np.array([0.3, 0.59, 0.11]))
    blanc = np.full(3, 255, np.float32)
    return c * min(1, 165 / clarte(c)), d, blanc if clarte(l) < clarte(c) else l


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def planche(chemin, calques, z=2):
    """Chaque case à la taille de l'app (78 x 68, dessin 70 x 56), z pixels par point."""
    noms, w, h = list(ALIMENTS), 92, 80
    im = Image.new('RGB', ((100 + w * len(noms)) * z, (26 + h * len(calques)) * z), 'white')
    dr = ImageDraw.Draw(im)
    try:
        po = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 12 * z)
    except OSError:
        po = ImageFont.load_default()
    for j, n in enumerate(noms):
        dr.text(((100 + w * j + 8) * z, 6 * z), n, 'black', po)
    for i, (f, cs) in enumerate(calques.items()):
        dr.text((6 * z, (26 + h * i + 28) * z), f, 'black', po)
        for j, n in enumerate(noms):
            p = np.full((H * ECH, L * ECH, 3), 255, np.float32)
            for a, t in zip(cs, teintes(ALIMENTS[n])):
                p = p * (1 - a[..., None]) + t * a[..., None]
            x, y = 100 + w * j, 26 + h * i
            dr.rounded_rectangle((x * z, y * z, (x + 78) * z, (y + 68) * z), 18 * z, outline='#E4E6DC', width=round(1.5 * z))
            v = Image.fromarray(p.round().astype(np.uint8)).resize((L * z, H * z), Image.LANCZOS)
            im.paste(v, ((x + 4) * z, (y + 6) * z))
    im.save(chemin)


def main():
    os.makedirs(SORTIE, exist_ok=True)
    tout = {}
    for nom in FORMES:
        cs = tout[nom] = dessiner(nom)
        for c, a in zip(CALQUES, cs):
            o = webp(a)
            if len(o) >= POIDS_MAX:
                sys.exit(f'{nom}-{c} : {len(o)} octets, trop lourd')
            with open(os.path.join(SORTIE, f'{nom}-{c}.webp'), 'wb') as s:
                s.write(o)
            print(f'{nom}-{c} {len(o)}')
    if '--planche' in sys.argv:
        planche(sys.argv[sys.argv.index('--planche') + 1], tout)


if __name__ == '__main__':
    main()
