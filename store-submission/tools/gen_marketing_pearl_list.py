#!/usr/bin/env python3
import base64, os

HERE  = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.environ.get("SHOTS", os.path.join(HERE, "..", "screenshots"))
OUT   = os.environ.get("OUT", os.path.join(HERE, "..", "screenshots", "marketing"))
os.makedirs(OUT, exist_ok=True)

def b64(path):
    with open(path, "rb") as f:
        return base64.b64encode(f.read()).decode()

# Langue des visuels : LANGUE=fr|en|de|… ; textes traduits dans TEXTES (JSON
# { "<langue>": { "maliste": [titre, sous-titre], …, "hero": "…" } }).
LANGUE = os.environ.get("LANGUE", "fr")
TEXTES_FR = {
    "maliste":   ["VOTRE<br>LISTE", "Écrivez vos courses en langage naturel"],
    "produits":  ["TROUVEZ<br>TOUT", "Chaque article dans les boutiques près de vous"],
    "boutiques": ["BOUTIQUES<br>LOCALES", "Parcourez les commerces autour de vous"],
    "panier":    ["COMMANDEZ", "Click &amp; Collect ou livraison, en un clic"],
    "profil":    ["TOUT<br>EN UN", "Commandes, favoris et adresses réunis"],
    "hero":      "Vos courses locales, en un clin d'œil",
}
TEXTES = TEXTES_FR
if os.environ.get("TEXTES"):
    import json
    TEXTES = json.load(open(os.environ["TEXTES"], encoding="utf-8")).get(LANGUE, TEXTES_FR)
SENS = "rtl" if LANGUE in ("ar",) else "ltr"

# (fichier, clé de texte, hero?)
SCREENS = [
    ("04_maliste.png",           "maliste",   True),
    ("02_boutique_produits.png", "produits",  False),
    ("01_boutiques.png",         "boutiques", False),
    ("03_panier.png",            "panier",    False),
    ("05_profil.png",            "profil",    False),
]

TPL = """<!doctype html><html lang="{lang}" dir="{sens}"><head><meta charset="utf-8"><style>
*{{margin:0;padding:0;box-sizing:border-box;}}
html,body{{width:1242px;height:2688px;overflow:hidden;font-family:-apple-system,'Helvetica Neue','Segoe UI',Arial,sans-serif;}}
.canvas{{position:relative;width:1242px;height:2688px;overflow:hidden;
  background:#D7F25C;}}
.blob{{position:absolute;border-radius:50%;background:rgba(20,22,10,.05);}}
.b1{{width:1000px;height:1000px;top:-360px;right:-320px;background:rgba(20,22,10,.06);}}
.b2{{width:560px;height:560px;bottom:-160px;left:-190px;}}
.b3{{width:230px;height:230px;top:760px;left:120px;background:rgba(20,22,10,.04);}}
.brand{{position:absolute;top:96px;left:0;right:0;text-align:center;
  font-size:52px;font-weight:800;color:#14160A;letter-spacing:-1px;}}
.brand .dot{{color:#00A586;}}
.cap{{position:absolute;top:224px;left:0;right:0;text-align:center;padding:0 90px;}}
.title{{font-size:150px;font-weight:800;color:#14160A;letter-spacing:-3px;line-height:.92;text-transform:uppercase;}}
.sub{{font-size:50px;font-weight:500;color:#2B2E1A;margin-top:34px;line-height:1.24;}}
.stars{{margin-top:30px;font-size:56px;color:#00A586;letter-spacing:6px;}}
.rate{{font-size:34px;color:#2B2E1A;font-weight:600;margin-top:6px;letter-spacing:1px;}}
.phone-wrap{{position:absolute;left:0;right:0;top:720px;bottom:80px;display:flex;align-items:center;justify-content:center;}}
.phone{{width:700px;background:#0A0A0E;border-radius:92px;padding:16px;
  box-shadow:0 70px 130px rgba(20,22,10,.28), 0 0 0 3px rgba(0,0,0,.25);}}
.phone img{{display:block;width:100%;border-radius:78px;}}
</style></head><body>
<div class="canvas">
  <div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div>
  <div class="brand">Pearl List<span class="dot">.</span></div>
  <div class="cap">
    <div class="title">{title}</div>
    <div class="sub">{sub}</div>
    {hero}
  </div>
  <div class="phone-wrap"><div class="phone"><img src="data:image/png;base64,{img}"></div></div>
</div>
</body></html>"""

HERO = '<div class="stars">★★★★★</div><div class="rate">{}</div>'

for i,(f,cle,hero) in enumerate(SCREENS, start=1):
    title, sub = TEXTES[cle]
    html = TPL.format(title=title, sub=sub, img=b64(os.path.join(SHOTS,f)), lang=LANGUE, sens=SENS,
                      hero=(HERO.format(TEXTES["hero"]) if hero else ""))
    p = os.path.join(OUT, f"mkt_{LANGUE}_{i}.html")
    with open(p,"w",encoding="utf-8") as out: out.write(html)
    print("wrote", p)
print("DONE")
