#!/usr/bin/env python3
"""Captures App Store / Google Play de Pearl List (charte claire vert fluo).

Même composition que les 5 captures en ligne (titre, sous-titre, téléphone,
carte qui sort du téléphone), recolorée selon PALETTE_CLAIRE
(components/ui/marche.js).

Usage :
  LANGUE=fr OUT=/chemin/sortie python3 gen_store_pearl_list.py
Produit OUT/appstore/<langue>/0X-*.png (1290x2796) et OUT/play/<langue>/0X-*.png (1080x2160).

Toutes les cotes sont écrites dans un repère de 1188 x 2576 (celui de la
référence affichée), mis à l'échelle à la sortie.
"""
import os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
LANGUE = os.environ.get("LANGUE", "fr")
OUT = os.environ.get("OUT", os.path.join(HERE, "..", "screenshots", "store-pearl-list"))
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SENS = "rtl" if LANGUE in ("ar",) else "ltr"

# ---------------------------------------------------------------- couleurs
INK = "#14160A"; MUTED = "#5C626A"; FAINT = "#80868E"; BORDER = "#E3E6E1"
BG = "#F5F6F3"; LIME = "#D7F25C"; OLIVE = "#4F6B00"; SOFT = "#F1F8D9"
CONT = "#B3CF45"; SUBTLE = "#EEF0EC"; RED = "#D92D20"; REDSOFT = "#FCE8E6"
CASEVIDE = "#B7BCC2"
# rayons dans le repère maquette (2,5 px/pt affiché à 1188 de large ≈ 2,3)
R_BTN = 32; R_CARTE = 46; R_PUCE = 28

# ---------------------------------------------------------------- textes
TEXTES = {
    "fr": {
        "s1": {"titre": ["VOTRE LISTE"], "sous": ["Écrivez vos courses comme vous parlez"],
               "pastille": "Partagée avec vos proches"},
        "s2": {"titre": ["COMPAREZ"], "sous": ["Chaque article trouvé dans", "les commerces proches"]},
        "s3": {"titre": ["COMMERCES", "DE QUARTIER"], "sous": ["Primeurs, crèmeries et", "épiceries près de chez vous"]},
        "s4": {"titre": ["COMMANDEZ"], "sous": ["Click &amp; Collect ou livraison, en un geste"]},
        "s5": {"titre": ["SUIVEZ TOUT"], "sous": ["Votre commande, étape par étape"]},
        "onglets": ["Ma Liste", "Produits", "Boutiques", "Panier", "Profil"],
        "maliste": "Ma Liste", "selection": ["8 produits", "sélectionnés"], "partager": "Partager",
        "scan": "Scan", "courses": "Courses de la semaine", "ajouter_ph": "Ajouter un article (ex: \"2 pommes...",
        "tout_sel": "Tout sélectionner", "tout_barrer": "Tout barrer",
        "tomates": "Tomates", "oeufs": "Œufs", "lait": "Lait", "baguette": "Baguette", "pommes": "Pommes",
        "masquer": "Masquer les articles barrés", "trouver": "Trouver les produits exacts (8)",
        "produits": "Produits", "boutiques_n": "boutiques", "cc": "Click &amp; Collect", "livraison": "Livraison",
        "equilibre": "Équilibré", "moins_cher": "Moins cher", "plus_rapide": "Plus rapide",
        "proposition": "Proposition: Équilibré", "total": "Total", "quantite": "quantité", "boutiques": "Boutiques",
        "primeur": "Primeur Saint-Martin", "articles2": "2 articles", "tomates_grappe": "Tomates grappe",
        "tomates_grappe_2l": ["Tomates", "grappe"], "origine": "Origine France · 1kg", "pommes_gala": "Pommes Gala",
        "ajouter2": "Ajouter (2)",
        "adresse": "12 Rue du Faubourg Saint-Martin, 75010 Paris", "rechercher": "Rechercher un produit...",
        "legumes": "Légumes", "fruits": "Fruits", "tomates_cerise": "Tomates cerise", "fraises": "Fraises",
        "bananes": "Bananes", "carottes": "Carottes", "salade": "Salade verte",
        "panier": "Panier", "articles10": "10 articles", "art_prix1": "2 articles • 6.10 €",
        "ajouter_produit": "Ajouter un produit", "cremerie": "Crèmerie des Halles", "art_prix2": "5 articles • 10.80 €",
        "total_produits": "Total produits", "confirmer": "Confirmer la commande",
        "suivi": "Suivi de commande", "numero": "N° #482173", "confirmee": "Commande confirmée",
        "paragraphe": ["Votre commande sera préparée pour le", "retrait. Suivez son statut dans Profil ·", "Commandes."],
        "preparation": "Préparation en cours", "prete": "Commande prête", "retiree": "Retirée",
        "recap": "Récapitulatif", "l1": "1x Tomates grappe", "l2": "1x Pommes Gala", "termine": "Terminé",
    },
}
# Autres langues : textes_store/<langue>.json (mêmes clés que "fr" ; une clé absente reprend le français).
_fichier = os.path.join(os.path.dirname(os.path.abspath(__file__)), "textes_store", LANGUE + ".json")
if LANGUE != "fr" and os.path.exists(_fichier):
    import json as _json
    TEXTES[LANGUE] = {**TEXTES["fr"], **_json.load(open(_fichier, encoding="utf-8"))}
T = TEXTES.get(LANGUE, TEXTES["fr"])

# ---------------------------------------------------------------- icônes
def ico(name, size, color, sw=2.0, fill="none"):
    P = {
        "share": '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
        "scan": '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/>',
        "swap": '<path d="M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
        "down": '<path d="M6 9l6 6 6-6"/>',
        "back": '<path d="M15 18l-6-6 6-6"/>',
        "users": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
        "plus": '<path d="M12 5v14M5 12h14"/>',
        "minus": '<path d="M5 12h14"/>',
        "check": '<path d="M20 6L9 17l-5-5"/>',
        "trash": '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
        "bagcheck": '<path d="M5 8h14l-1 13H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="M9.5 14.5l2 2 3.5-3.5"/>',
        "bag": '<path d="M5 8h14l-1 13H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
        "store": '<path d="M3 9l1.6-5h14.8L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 11.5V20h14v-8.5"/><path d="M9.5 20v-5h5v5"/>',
        "bike": '<circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17v-3.5l-3-3 4-3 2 3h2.5"/>',
        "tag": '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
        "heart": '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.6 1-1.1a5.5 5.5 0 0 0 0-7.7z"/>',
        "cart": '<path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.5L22 7H6"/><circle cx="9.5" cy="20.5" r="1.3"/><circle cx="18" cy="20.5" r="1.3"/>',
        "search": '<circle cx="11" cy="11" r="7.5"/><path d="M21 21l-4.6-4.6"/>',
        "x": '<path d="M18 6L6 18M6 6l12 12"/>',
        "menu": '<path d="M4 7h16M4 12h16M4 17h16"/>',
        "user": '<path d="M20 21v-1.5a4.5 4.5 0 0 0-4.5-4.5h-7A4.5 4.5 0 0 0 4 19.5V21"/><circle cx="12" cy="7.5" r="4"/>',
        "pluscircle": '<circle cx="12" cy="12" r="9.5"/><path d="M12 8v8M8 12h8"/>',
        "checkcircle": '<circle cx="12" cy="12" r="9.5"/><path d="M8 12.3l2.7 2.7L16.2 9.5"/>',
        "dcheck": '<path d="M2 12.5l5 5L17 7.5M12.5 17l1 .5 8.5-10"/>',
    }[name]
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="{fill}" stroke="{color}" '
            f'stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" style="display:block">{P}</svg>')

# ---------------------------------------------------------------- briques
def box(x1, y1, x2, y2, st="", inner=""):
    return (f'<div style="position:absolute;left:{x1}px;top:{y1}px;width:{x2-x1}px;height:{y2-y1}px;{st}">'
            f'{inner}</div>')

def cbox(x1, y1, x2, y2, st="", inner=""):
    """Boîte dont le contenu est centré."""
    return box(x1, y1, x2, y2, "display:flex;align-items:center;justify-content:center;" + st, inner)

def t(x, y, txt, size, w=600, c=INK, align="left", st=""):
    """Texte centré verticalement sur y ; ancré à gauche (x = début), à droite (x = fin) ou au centre."""
    h = size * 1.3
    if align == "left":
        pos = f"left:{x}px;"
    elif align == "right":
        pos = f"left:{x-1100}px;width:1100px;text-align:right;"
    else:
        pos = f"left:{x-600}px;width:1200px;text-align:center;"
    return (f'<div style="position:absolute;{pos}top:{y-h/2:.1f}px;height:{h:.1f}px;line-height:{h:.1f}px;'
            f'font-size:{size}px;font-weight:{w};color:{c};white-space:nowrap;{st}">{txt}</div>')

def check_case(x1, y1, s, r=None):
    r = r if r is not None else s * 0.26
    return cbox(x1, y1, x1 + s, y1 + s, f"background:{LIME};border-radius:{r}px;", ico("check", s * 0.6, INK, 2.6))

def emoji_rond(cx, cy, d, e, bg="#FDE3E3"):
    return cbox(cx - d/2, cy - d/2, cx + d/2, cy + d/2, f"background:{bg};border-radius:50%;font-size:{d*0.5}px;", e)

def emoji_carre(x1, y1, s, e, bg, r=26):
    return cbox(x1, y1, x1 + s, y1 + s, f"background:{bg};border-radius:{r}px;font-size:{s*0.52}px;", e)

def bouton_plein(x1, y1, x2, y2, icone, txt, size, r=R_BTN):
    inner = (f'<div style="display:flex;align-items:center;gap:{size*0.5}px;font-size:{size}px;font-weight:700;color:{INK}">'
             f'{ico(icone, size*1.05, INK, 2.2)}<span>{txt}</span></div>')
    return cbox(x1, y1, x2, y2, f"background:{LIME};border-radius:{r}px;", inner)

def plus_btn(x1, y1, s, r=None):
    r = r if r is not None else min(R_BTN, s * 0.3)
    return cbox(x1, y1, x1 + s, y1 + s, f"background:{LIME};border-radius:{r}px;", ico("plus", s * 0.42, INK, 2.2))

CARTE_SORTIE = "background:#FFFFFF;box-shadow:0 30px 70px rgba(20,22,10,.22),0 6px 18px rgba(20,22,10,.10);"

# ---------------------------------------------------------------- téléphone
def statut():
    sig = ''.join(f'<rect x="{i*6}" y="{14-4-i*3}" width="4" height="{4+i*3}" rx="1" fill="#000"/>' for i in range(4))
    return (t(301, 637, "9:41", 40, 600, "#000", "center")
            + cbox(452, 600, 738, 683, "background:#000;border-radius:42px;")
            + box(809, 622, 855, 650, "", f'<svg width="46" height="28" viewBox="0 0 22 14">{sig}</svg>')
            + box(866, 619, 906, 650, "", '<svg width="38" height="30" viewBox="0 0 24 18"><path d="M2 7a14 14 0 0 1 20 0M5.5 10.5a9 9 0 0 1 13 0M9 14a4 4 0 0 1 6 0" fill="none" stroke="#000" stroke-width="2.6" stroke-linecap="round"/></svg>')
            + box(918, 620, 980, 650, "",
                  '<svg width="62" height="30" viewBox="0 0 31 15"><rect x="1" y="1" width="26" height="13" rx="4" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="1.4"/>'
                  '<rect x="3" y="3" width="22" height="9" rx="2.4" fill="#000"/><path d="M29 5.5v4" stroke="#000" stroke-opacity=".45" stroke-width="1.6" stroke-linecap="round"/></svg>'))

def onglets(actif, badge=None):
    icones = ["menu", "tag", "store", "bag", "user"]
    xs = [235, 414, 595, 775, 956]
    h = box(145, 2327, 1045, 2576, f"background:rgba(255,255,255,.97);border-top:2px solid {BORDER};")
    for i, (ic, x) in enumerate(zip(icones, xs)):
        on = i == actif
        if on:
            h += cbox(x - 37, 2340, x + 37, 2414, f"background:{LIME};border-radius:50%;", ico(ic, 46, INK, 2.3))
        else:
            h += cbox(x - 30, 2347, x + 30, 2407, "", ico(ic, 52, FAINT, 1.8))
        h += t(x, 2427, T["onglets"][i], 23, 800 if on else 500, INK if on else FAINT, "center")
        if badge and i == badge[0]:
            h += cbox(x + 14, 2338, x + 14 + max(42, 18 * len(badge[1]) + 20), 2380,
                      f"background:{RED};border-radius:21px;color:#fff;font-size:24px;font-weight:700;border:3px solid #fff;", badge[1])
    return h

def telephone(contenu, barre=True):
    """Coque noire + écran clippé ; contenu positionné en coordonnées page."""
    coque = box(117, 547, 1072, 2548, "background:#17181C;border-radius:172px;"
                "box-shadow:0 60px 120px rgba(20,22,10,.30),0 0 0 3px #2a2b30 inset;")
    ecran = (f'<div style="position:absolute;left:145px;top:575px;width:900px;height:1955px;border-radius:146px;'
             f'overflow:hidden;background:{BG};"><div style="position:absolute;left:-145px;top:-575px;width:1188px;height:2576px;">'
             f'{contenu}{statut()}'
             f'{box(440, 2500, 750, 2511, "background:#000;border-radius:6px;")}'
             f'</div></div>')
    return coque + ecran

# ---------------------------------------------------------------- écrans
def ecran1():
    c = ""
    c += t(190, 760, T["maliste"], 62, 800, INK, st="letter-spacing:-1.2px")
    c += t(190, 818, T["selection"][0], 30, 600, MUTED) + t(190, 856, T["selection"][1], 30, 600, MUTED)
    sec = f"background:#fff;border:2px solid {BORDER};border-radius:{R_BTN}px;"
    c += cbox(540, 757, 783, 842, sec, f'<div style="display:flex;gap:16px;align-items:center;font-size:32px;font-weight:600;color:{INK}">{ico("share",34,INK)}Partager</div>'.replace("Partager", T["partager"]))
    c += cbox(808, 757, 998, 842, sec, f'<div style="display:flex;gap:16px;align-items:center;font-size:32px;font-weight:600;color:{INK}">{ico("scan",34,INK)}{T["scan"]}</div>')
    c += box(190, 897, 735, 972, sec, f'<div style="position:absolute;left:30px;top:20px">{ico("swap",34,INK)}</div>'
             + t(84, 37, T["courses"], 34, 700) + f'<div style="position:absolute;right:30px;top:22px">{ico("down",30,MUTED)}</div>')
    c += cbox(887, 905, 998, 965, f"background:#fff;border:2px solid {BORDER};border-radius:{R_PUCE}px;",
              f'<div style="display:flex;gap:10px;align-items:center;font-size:30px;font-weight:700;color:{INK}">{ico("users",30,INK,2.2)}2</div>')
    c += box(190, 1010, 855, 1128, f"background:#fff;border:2px solid {BORDER};border-radius:{R_BTN}px;",
             t(38, 59, T["ajouter_ph"], 34, 400, FAINT))
    c += plus_btn(880, 1010, 118)
    c += cbox(190, 1162, 506, 1240, f"background:{LIME};border-radius:{R_BTN}px;font-size:30px;font-weight:700;color:{INK};", T["tout_sel"])
    c += cbox(527, 1162, 750, 1240, f"background:#fff;border:2px solid {BORDER};border-radius:{R_BTN}px;font-size:30px;font-weight:600;color:{MUTED};", T["tout_barrer"])
    c += cbox(882, 1162, 998, 1240, f"background:#fff;border:2px solid {BORDER};border-radius:{R_BTN}px;",
              f'<div style="display:flex;gap:8px;align-items:center;font-size:30px;font-weight:700;color:{RED}">{ico("trash",30,RED)}8</div>')
    c += box(190, 1265, 998, 1393, f"background:#fff;border:2px solid {BORDER};border-radius:{R_CARTE}px;")
    rows = [(1420, T["oeufs"], "12", "u", False), (1573, T["lait"], "2", "L", True),
            (1726, T["baguette"], "2", "u", False), (1878, T["pommes"], "1", "kg", True)]
    for y, nom, q, u, on in rows:
        cy = y + 64
        r = box(190, y, 998, y + 128, f"background:#fff;border:2px solid {BORDER};border-radius:{R_CARTE}px;")
        r += check_case(225, cy - 28, 56, 16)
        r += t(308, cy, nom, 36, 700)
        r += box(590, cy - 34, 788, cy + 34, f"background:{SUBTLE};border-radius:22px;")
        r += cbox(600, cy - 26, 656, cy + 26, "background:#fff;border-radius:16px;", ico("minus", 26, INK))
        r += t(689, cy, q, 32, 700, INK, "center")
        r += cbox(723, cy - 26, 779, cy + 26, "background:#fff;border-radius:16px;", ico("plus", 26, INK))
        if on:
            r += cbox(803, cy - 33, 872, cy + 33, f"background:{LIME};border-radius:20px;font-size:28px;font-weight:700;color:{INK};", u)
        else:
            r += cbox(803, cy - 33, 872, cy + 33, f"background:#fff;border:2px solid {BORDER};border-radius:20px;font-size:28px;font-weight:600;color:{MUTED};", u)
        r += cbox(896, cy - 34, 964, cy + 34, f"border:3px solid {CASEVIDE};border-radius:50%;", ico("check", 30, CASEVIDE, 1.8))
        c += r
    c += box(190, 2030, 998, 2158, f"background:#fff;border:2px solid {BORDER};border-radius:{R_CARTE}px;")
    # feuille du bas
    c += box(150, 2052, 1040, 2327, "background:#fff;border-radius:50px 50px 0 0;box-shadow:0 -12px 40px rgba(20,22,10,.06);")
    c += box(340, 2083, 437, 2140, f"background:{SUBTLE};border-radius:29px;", box(4, 4, 53, 53, "background:#fff;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,.18);"))
    c += t(457, 2111, T["masquer"], 32, 600, MUTED)
    c += bouton_plein(190, 2165, 998, 2288, "bagcheck", T["trouver"], 40)
    c += onglets(0)
    sortie = box(63, 1207, 1148, 1380, CARTE_SORTIE + "border-radius:56px;",
                 check_case(47, 51, 73, 20)
                 + t(159, 88, T["tomates"], 50, 700)
                 + box(537, 41, 802, 133, f"background:{SUBTLE};border-radius:30px;")
                 + cbox(549, 52, 623, 122, "background:#fff;border-radius:22px;", ico("minus", 34, INK))
                 + t(669, 87, "1", 42, 700, INK, "center")
                 + cbox(717, 52, 790, 122, "background:#fff;border-radius:22px;", ico("plus", 34, INK))
                 + cbox(822, 41, 914, 133, f"background:{LIME};border-radius:26px;font-size:38px;font-weight:700;color:{INK};", "kg")
                 + cbox(947, 42, 1037, 132, f"border:3px solid {CASEVIDE};border-radius:50%;", ico("check", 40, CASEVIDE, 1.6)))
    tete = entete(T["s1"]) + cbox(277, 352, 912, 428, f"background:{INK};border-radius:38px;",
        f'<div style="display:flex;align-items:center;gap:18px;font-size:42px;font-weight:700;color:#fff">'
        f'<span style="width:28px;height:28px;border-radius:50%;background:{LIME};display:inline-block"></span>{T["s1"]["pastille"]}</div>')
    return tete, telephone(c) + sortie

def ecran2():
    c = ""
    c += t(190, 760, T["produits"], 62, 800, INK, st="letter-spacing:-1.2px")
    c += cbox(737, 727, 998, 792, f"background:#fff;border:2px solid {BORDER};border-radius:{R_PUCE}px;",
              f'<div style="display:flex;gap:12px;align-items:center;font-size:30px;font-weight:600;color:{MUTED}">{ico("store",34,INK,2.1)}<b style="color:{INK};font-size:34px">3</b>{T["boutiques_n"]}</div>')
    c += box(190, 818, 998, 928, f"background:{SUBTLE};border-radius:{R_BTN}px;")
    c += cbox(200, 828, 595, 918, f"background:{LIME};border-radius:24px;",
              f'<div style="display:flex;gap:16px;align-items:center;font-size:34px;font-weight:700;color:{INK}">{ico("bag",36,INK,2.1)}{T["cc"]}</div>')
    c += cbox(595, 828, 990, 918, "", f'<div style="display:flex;gap:16px;align-items:center;font-size:34px;font-weight:600;color:{MUTED}">{ico("bike",36,MUTED,1.9)}{T["livraison"]}</div>')
    c += cbox(190, 965, 383, 1038, f"background:{LIME};border-radius:{R_PUCE}px;font-size:30px;font-weight:700;color:{INK};", T["equilibre"])
    c += cbox(405, 965, 627, 1038, f"background:#fff;border:2px solid {BORDER};border-radius:{R_PUCE}px;font-size:30px;font-weight:600;color:{MUTED};", T["moins_cher"])
    c += cbox(650, 965, 872, 1038, f"background:#fff;border:2px solid {BORDER};border-radius:{R_PUCE}px;font-size:30px;font-weight:600;color:{MUTED};", T["plus_rapide"])
    c += cbox(903, 958, 990, 1043, f"background:{REDSOFT};border-radius:{R_BTN}px;", ico("trash", 36, RED))
    # carte boutique sélectionnée
    c += box(190, 1300, 998, 1900, f"background:#fff;border:4px solid {CONT};border-radius:{R_CARTE}px;")
    c += check_case(225, 1395, 46, 13)
    c += cbox(294, 1367, 395, 1467, f"background:{SUBTLE};border-radius:26px;", ico("store", 50, INK, 2.1))
    c += t(424, 1383, T["primeur"], 38, 600)
    c += box(424, 1422, 622, 1470, f"background:{SUBTLE};border-radius:24px;",
             f'<div style="position:absolute;left:18px;top:10px">{ico("tag",28,MUTED)}</div>' + t(56, 24, T["articles2"], 30, 600, MUTED))
    c += cbox(878, 1375, 964, 1460, f"background:{SOFT};border:3px solid {CONT};border-radius:24px;", ico("heart", 36, OLIVE, 0, OLIVE))
    c += box(225, 1499, 964, 1501, f"background:{BORDER};")
    c += box(225, 1530, 964, 1765, f"background:{BG};border-radius:40px;")
    c += check_case(252, 1625, 46, 13)
    c += emoji_rond(372, 1648, 100, "🍅")
    c += t(448, 1580, T["tomates_grappe_2l"][0], 36, 700) + t(448, 1625, T["tomates_grappe_2l"][1], 36, 700)
    c += t(448, 1668, T["origine"], 30, 500, MUTED)
    c += t(448, 1717, "3.20 €", 38, 700) + box(583, 1700, 619, 1736, "", ico("heart", 36, RED, 0, RED))
    c += box(722, 1612, 935, 1685, f"background:#fff;border:2px solid {BORDER};border-radius:24px;")
    c += cbox(732, 1620, 792, 1677, f"background:{REDSOFT};border-radius:18px;", ico("trash", 28, RED))
    c += t(828, 1649, "1", 34, 700, INK, "center")
    c += plus_btn(863, 1617, 64, 18)
    c += box(225, 1794, 964, 1796, f"background:{BORDER};")
    # feuille
    c += box(150, 1828, 1040, 2327, "background:#fff;border-radius:50px 50px 0 0;box-shadow:0 -14px 40px rgba(20,22,10,.07);")
    for y, nom, e, prix in [(1903, T["tomates_grappe"], "🍅", "3.20 €"), (2026, T["pommes_gala"], "🍎", "2.90 €")]:
        c += emoji_rond(231, y, 82, e)
        c += t(297, y - 18, nom, 34, 700) + t(297, y + 18, T["primeur"], 30, 500, MUTED)
        c += t(862, y, "x1", 30, 600, MUTED, "center") + t(998, y, prix, 34, 700, OLIVE, "right")
    c += box(190, 1964, 998, 1966, f"background:{BORDER};") + box(190, 2086, 998, 2088, f"background:{BORDER};")
    c += t(190, 2137, T["articles2"], 34, 600, MUTED) + t(998, 2137, "6.10 €", 44, 800, OLIVE, "right")
    c += bouton_plein(190, 2178, 998, 2298, "cart", T["ajouter2"], 40)
    c += onglets(1)
    def col(x, v, l):
        return t(x, 155, v, 56, 800) + t(x, 211, l, 36, 500, FAINT)
    sortie = box(40, 1057, 1092, 1333, CARTE_SORTIE + "border-radius:56px;",
                 t(46, 71, T["proposition"], 40, 600, MUTED)
                 + col(46, "22.90 €", T["total"]) + box(361, 123, 363, 233, f"background:{BORDER};")
                 + col(375, "10", T["quantite"]) + box(689, 123, 691, 233, f"background:{BORDER};")
                 + col(706, "3", T["boutiques"]))
    return entete(T["s2"]), telephone(c) + sortie

def ecran3():
    c = ""
    c += box(145, 575, 1045, 820, "background:#fff;")
    c += cbox(172, 705, 263, 797, f"background:{SUBTLE};border-radius:{R_BTN}px;", ico("back", 40, INK, 2.4))
    c += t(283, 731, T["primeur"], 44, 800, INK, st="letter-spacing:-.5px")
    c += t(283, 778, T["adresse"], 28, 500, MUTED)
    c += box(145, 819, 1045, 821, f"background:{BORDER};")
    c += box(181, 851, 1008, 951, f"background:#fff;border:2px solid {BORDER};border-radius:{R_BTN}px;",
             f'<div style="position:absolute;left:30px;top:30px">{ico("search",38,FAINT)}</div>' + t(90, 50, T["rechercher"], 36, 400, FAINT))
    items = [(1000, T["tomates_grappe"], T["legumes"], "3.20 €", None, "🍅", "#FDE3E3"),
             (1203, T["tomates_cerise"], T["legumes"], "2.50 €", "2.95 €", "🍅", "#FDE3E3"),
             (1407, T["pommes_gala"], T["fruits"], "2.90 €", None, "🍎", "#FDE3E3"),
             (1815, T["bananes"], T["fruits"], "1.99 €", None, "🍌", "#FBF3CF"),
             (2018, T["carottes"], T["legumes"], "1.60 €", None, "🥕", "#FDEBD6"),
             (2222, T["salade"], T["legumes"], "", None, "🥬", "#DFF5E1")]
    for y, nom, cat, prix, ancien, e, fond in items:
        c += box(181, y, 1008, y + 178, f"background:#fff;border:2px solid {BORDER};border-radius:{R_CARTE}px;")
        c += emoji_carre(206, y + 24, 130, e, fond)
        c += t(364, y + 47, nom, 34, 700) + t(364, y + 84, cat, 28, 500, FAINT)
        if prix:
            c += t(364, y + 129, prix, 38, 800, OLIVE)
        if ancien:
            c += t(496, y + 133, ancien, 28, 500, FAINT, st="text-decoration:line-through")
        c += plus_btn(891, y + 43, 92, 28)
    c += onglets(2, (3, "2"))
    sortie = box(72, 1580, 1148, 1815, CARTE_SORTIE + "border-radius:52px;",
                 emoji_carre(34, 33, 167, "🍓", "#FDE3E3", 34)
                 + t(238, 63, T["fraises"], 46, 700) + t(238, 112, T["fruits"], 36, 500, FAINT)
                 + t(238, 170, "3.50 €", 48, 800, OLIVE)
                 + t(410, 174, "3.90 €", 38, 500, FAINT, st="text-decoration:line-through")
                 + plus_btn(924, 58, 119, 32))
    return entete(T["s3"]), telephone(c) + sortie

def ecran4():
    c = ""
    c += t(190, 760, T["panier"], 62, 800, INK, st="letter-spacing:-1.2px")
    c += t(190, 818, T["articles10"], 30, 600, MUTED)
    c += cbox(912, 737, 998, 823, f"background:{REDSOFT};border-radius:{R_BTN}px;", ico("trash", 38, RED))
    c += box(190, 875, 998, 1750, f"background:#fff;border:4px solid {CONT};border-radius:{R_CARTE}px;")
    c += check_case(225, 925, 55, 16)
    c += cbox(304, 908, 390, 995, f"background:{SUBTLE};border-radius:26px;", ico("store", 44, INK, 2.1))
    c += t(415, 932, T["primeur"], 38, 600) + t(415, 976, T["art_prix1"], 30, 500, MUTED)
    c += box(225, 1024, 964, 1026, f"background:{BORDER};")
    for dy, nom, e, prix in [(0, T["tomates_grappe"], "🍅", "3.20 €"), (238, T["pommes_gala"], "🍎", "2.90 €")]:
        c += check_case(225, 1122 + dy, 55, 16)
        c += emoji_rond(354, 1149 + dy, 102, e)
        c += t(429, 1081 + dy, nom, 36, 700) + t(429, 1125 + dy, T["origine"], 30, 500, MUTED)
        c += box(429, 1160 + dy, 650, 1238 + dy, f"background:{SUBTLE};border-radius:{R_BTN}px;")
        c += cbox(440, 1170 + dy, 498, 1228 + dy, "", ico("minus", 32, INK))
        c += t(540, 1199 + dy, "1", 34, 700, INK, "center")
        c += cbox(582, 1170 + dy, 640, 1228 + dy, "", ico("plus", 32, INK))
        c += t(964, 1107 + dy, prix, 38, 700, INK, "right")
        c += cbox(896, 1145 + dy, 964, 1213 + dy, f"background:{REDSOFT};border-radius:20px;", ico("trash", 30, RED))
    c += box(225, 1267, 964, 1269, f"background:{BORDER};")
    c += cbox(225, 1532, 964, 1633, f"border:3px dashed {CASEVIDE};border-radius:{R_BTN}px;",
              f'<div style="display:flex;gap:18px;align-items:center;font-size:34px;font-weight:600;color:{INK}">{ico("pluscircle",36,INK)}{T["ajouter_produit"]}</div>')
    c += box(225, 1644, 964, 1646, f"background:{BORDER};")
    c += t(225, 1696, T["articles2"], 30, 600, MUTED) + t(964, 1696, "6.10 €", 38, 800, OLIVE, "right")
    c += box(190, 1776, 998, 2300, f"background:#fff;border:4px solid {CONT};border-radius:{R_CARTE}px;")
    c += check_case(225, 1827, 55, 16)
    c += cbox(304, 1810, 390, 1897, f"background:{SUBTLE};border-radius:26px;", ico("store", 44, INK, 2.1))
    c += t(415, 1835, T["cremerie"], 38, 600) + t(415, 1878, T["art_prix2"], 30, 500, MUTED)
    c += box(225, 1926, 964, 1928, f"background:{BORDER};")
    c += onglets(3, (3, "10"))
    sortie = box(69, 1957, 1073, 2365, CARTE_SORTIE + "border-radius:56px;",
                 t(53, 69, T["total_produits"], 40, 600, MUTED) + t(951, 69, "10", 40, 700, INK, "right")
                 + t(53, 144, T["total"], 48, 800) + t(951, 144, "22.90 €", 64, 800, OLIVE, "right", "letter-spacing:-1px")
                 + bouton_plein(53, 213, 951, 361, "bike", T["confirmer"], 50))
    return entete(T["s4"]), telephone(c) + sortie

def ecran5():
    c = ""
    c += box(145, 575, 1045, 865, "background:#fff;")
    c += t(190, 748, T["suivi"], 58, 800, INK, st="letter-spacing:-1.2px")
    c += t(190, 813, T["numero"], 30, 600, MUTED)
    c += cbox(917, 705, 998, 787, f"background:{SUBTLE};border-radius:{R_BTN}px;", ico("x", 36, INK, 2.2))
    c += box(145, 864, 1045, 866, f"background:{BORDER};")
    c += cbox(471, 922, 719, 1170, f"background:{SOFT};border:5px solid {CONT};border-radius:50%;", ico("check", 110, OLIVE, 2))
    c += t(595, 1226, T["confirmee"], 34, 700, INK, "center")
    for i, l in enumerate(T["paragraphe"]):
        c += t(595, 1284 + i * 48, l, 32, 500, FAINT, "center")
    c += box(239, 1625, 243, 1885, f"background:{BORDER};")
    for y, ic, l in [(1625, "store", T["preparation"]), (1755, "bag", T["prete"]), (1885, "dcheck", T["retiree"])]:
        c += cbox(200, y - 41, 282, y + 41, f"background:{SUBTLE};border:3px solid {BG};border-radius:50%;", ico(ic, 36, FAINT, 2))
        c += t(316, y, l, 34, 600, FAINT)
    c += box(190, 1973, 998, 2288, f"background:#fff;border:2px solid {BORDER};border-radius:40px;")
    c += t(222, 2023, T["recap"], 30, 700, MUTED)
    c += box(222, 2067, 254, 2099, "", ico("store", 32, OLIVE, 2.2)) + t(269, 2083, T["primeur"], 32, 700, OLIVE)
    c += t(269, 2137, T["l1"], 31, 500) + t(965, 2137, "3.20 €", 31, 500, INK, "right")
    c += t(269, 2188, T["l2"], 31, 500) + t(965, 2188, "2.90 €", 31, 500, INK, "right")
    c += box(222, 2239, 254, 2271, "", ico("store", 32, OLIVE, 2.2)) + t(269, 2255, T["cremerie"], 32, 700, OLIVE)
    c += bouton_plein(190, 2332, 998, 2450, "checkcircle", T["termine"], 40)
    sortie = box(142, 1412, 1105, 1602, CARTE_SORTIE + "border-radius:56px;",
                 cbox(50, 45, 150, 145, f"background:{LIME};border-radius:50%;", ico("checkcircle", 54, INK, 2.2))
                 + t(192, 97, T["confirmee"], 42, 700)
                 + box(864, 72, 912, 120, "", ico("check", 48, OLIVE, 2)))
    return entete(T["s5"]), telephone(c, False) + sortie

# ---------------------------------------------------------------- page
def entete(s, decal=0):
    h = ""
    y = 165
    for l in s["titre"]:
        h += t(594, y, l, 136, 900, INK, "center",
               "letter-spacing:-4px;text-shadow:0 6px 24px rgba(255,255,255,.35)")
        y += 135
    y = y - 135 + 122
    for l in s["sous"]:
        h += t(594, y, l, 50, 600, "#2B2E1A", "center", "letter-spacing:-.3px")
        y += 63
    return h

FOND = ("background:"
        "radial-gradient(900px 700px at 1000px 300px, rgba(255,255,255,.28), transparent 70%),"
        "radial-gradient(700px 900px at -50px 1450px, rgba(255,255,255,.22), transparent 70%),"
        "radial-gradient(800px 1100px at 1250px 1500px, rgba(110,140,10,.16), transparent 70%),"
        "linear-gradient(180deg, #D7F25C 0%, #C8E64A 100%);")

def page(tete, groupe, play):
    if play:
        W, H, k = 1080, 2160, 1080 / 1188
        hh = 2376  # hauteur du repère en Play (2:1)
        s, haut = 0.905, 520
        tete_tr = "transform:translateY(-22px);"
        grp_tr = f"transform-origin:594px 547px;transform:translateY({haut-547}px) scale({s});"
    else:
        W, H, k = 1290, 2796, 1290 / 1188
        hh = 2576
        tete_tr = grp_tr = ""
    # RTL : sens de lecture résolu par paragraphe (ponctuation, chiffres), sans miroiter la maquette.
    BIDI = "#r div,#r span,#r b{unicode-bidi:plaintext}\n" if SENS == "rtl" else ""
    return f"""<!doctype html><html lang="{LANGUE}" dir="ltr"><head><meta charset="utf-8"><style>
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{width:{W}px;height:{H}px;overflow:hidden}}
body{{font-family:-apple-system,"SF Pro Display","SF Pro Text",Inter,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;{FOND}}}
#r{{position:absolute;left:0;top:0;width:1188px;height:{hh}px;transform-origin:0 0;transform:scale({k});direction:ltr}}
{BIDI}</style></head><body><div id="r">
<div style="position:absolute;inset:0;{tete_tr}" dir="{SENS}">{tete}</div>
<div style="position:absolute;left:0;top:0;width:1188px;height:2576px;{grp_tr}">{groupe}</div>
</div></body></html>"""

ECRANS = [("01-liste", ecran1), ("02-comparer", ecran2), ("03-commerces", ecran3),
          ("04-panier", ecran4), ("05-suivi", ecran5)]

def main():
    seuls = sys.argv[1:]
    for cible, play in (("appstore", False), ("play", True)):
        dossier = os.path.join(OUT, cible, LANGUE)
        os.makedirs(dossier, exist_ok=True)
        W, H = (1080, 2160) if play else (1290, 2796)
        for nom, f in ECRANS:
            if seuls and not any(nom.startswith(x) for x in seuls):
                continue
            tete, groupe = f()
            if T.get("decimale") == ",":  # option par langue (clé absente = inchangé) : 3.20 € -> 3,20 €
                import re as _re
                groupe = _re.sub(r"(\d)\.(\d\d)(?= €)", r"\1,\2", groupe)
            html = os.path.join(dossier, nom + ".html")
            png = os.path.join(dossier, nom + ".png")
            open(html, "w", encoding="utf-8").write(page(tete, groupe, play))
            subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=1",
                            f"--window-size={W},{H}", f"--screenshot={png}", "file://" + html],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            print(png)

if __name__ == "__main__":
    main()
