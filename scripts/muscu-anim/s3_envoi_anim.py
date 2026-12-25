"""Envoi des animations Muscu de Pearl List vers S3 (compartiment markerplacemobileapp), sur le serveur.

Copie de référence : scripts/muscu-anim/s3_envoi_anim.py du dépôt Pearl List, déposée dans
~/list-muscu-anim/ par scripts/muscu-anim-envoi.sh.

Usage (dans le venv Django) : python ~/list-muscu-anim/s3_envoi_anim.py <VERSION>
- envoie chaque fichier de ~/list-muscu-anim/v<VERSION>/<id>/{affiche,fNN}.webp vers
  uploads/list-muscu/anim/v<VERSION>/<id>/<même nom> (image/webp, cache d'un an immuable),
  JAMAIS par-dessus un objet existant (head_object d'abord) ;
- compte les fichiers en ligne sous uploads/list-muscu/anim/v<VERSION>/ ;
- vérifie 3 adresses CloudFront en HTTP 200.
Sortie : « NOUVEAUX n », « DEJA n », « EN LIGNE n / attendus m », « CDN 200 <adresse> », puis « TOUT OK » ;
code de sortie 1 au moindre manque. Les identifiants viennent des réglages Django et ne sont jamais affichés.
"""
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

APP = "/home/ubuntu/Backend-Marketplace-Python/Marketplace---Pearl-Streets/BackendPython/Marketplace"
DOSSIER = os.path.expanduser("~/list-muscu-anim")
BUCKET = "markerplacemobileapp"
RACINE = "uploads/list-muscu/anim/"
CDN = "https://d24hrna6wu3lb7.cloudfront.net/"
VERSION_RE = re.compile(r"^[0-9a-f]{6,16}$")
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,79}$")
IMAGE_RE = re.compile(r"^(affiche|f\d{2,3})\.webp$")

if len(sys.argv) < 2 or not VERSION_RE.match(sys.argv[1]):
    print("usage : s3_envoi_anim.py <VERSION> (hexadécimal)")
    sys.exit(2)
VERSION = sys.argv[1]
LOCAL = os.path.join(DOSSIER, "v" + VERSION)
PREFIXE = RACINE + "v" + VERSION + "/"
if not os.path.isdir(LOCAL):
    print("dossier absent : " + LOCAL)
    sys.exit(2)

sys.path.insert(0, APP)
os.chdir(APP)
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Marketplace.settings")
import django  # noqa: E402

django.setup()
from django.conf import settings  # noqa: E402
import boto3  # noqa: E402
from botocore.exceptions import ClientError  # noqa: E402

s3 = boto3.client(
    "s3",
    aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
    aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
    region_name=getattr(settings, "AWS_S3_REGION_NAME", None) or "us-east-1",
)


def existe(cle):
    try:
        s3.head_object(Bucket=BUCKET, Key=cle)
        return True
    except ClientError as e:
        code = str(e.response.get("Error", {}).get("Code", ""))
        if code in ("404", "NoSuchKey", "NotFound"):
            return False
        raise


def webp_ok(chemin):
    try:
        with open(chemin, "rb") as f:
            t = f.read(16)
        return len(t) == 16 and t[:4] == b"RIFF" and t[8:12] == b"WEBP" and 500 <= os.path.getsize(chemin) <= 400000
    except OSError:
        return False


def fichiers():
    out = []
    for ident in sorted(os.listdir(LOCAL)):
        d = os.path.join(LOCAL, ident)
        if not os.path.isdir(d) or not ID_RE.match(ident):
            continue
        for nom in sorted(os.listdir(d)):
            chemin = os.path.join(d, nom)
            if IMAGE_RE.match(nom) and os.path.isfile(chemin):
                out.append((ident + "/" + nom, chemin))
    return out


def envoyer_un(element):
    rel, chemin = element
    if not webp_ok(chemin):
        print("REFUS " + rel)
        return "refus"
    cle = PREFIXE + rel
    if existe(cle):
        return "deja"
    with open(chemin, "rb") as f:
        s3.put_object(
            Bucket=BUCKET,
            Key=cle,
            Body=f,
            ContentType="image/webp",
            CacheControl="public, max-age=31536000, immutable",
        )
    return "nouveau"


def envoyer(liste):
    nouveaux, deja, refus = 0, 0, 0
    # Huit envois à la fois : environ 18 000 petits fichiers par série.
    with ThreadPoolExecutor(8) as groupe:
        for res in groupe.map(envoyer_un, liste):
            nouveaux += res == "nouveau"
            deja += res == "deja"
            refus += res == "refus"
            if res == "nouveau" and nouveaux % 1000 == 0:
                print("... %d envoyés" % nouveaux, flush=True)
    print("NOUVEAUX %d" % nouveaux)
    print("DEJA %d" % deja)
    return refus


def en_ligne():
    n, jeton = 0, None
    while True:
        kw = {"Bucket": BUCKET, "Prefix": PREFIXE, "MaxKeys": 1000}
        if jeton:
            kw["ContinuationToken"] = jeton
        rep = s3.list_objects_v2(**kw)
        n += sum(1 for o in rep.get("Contents", []) if o["Key"].endswith(".webp"))
        if not rep.get("IsTruncated"):
            return n
        jeton = rep.get("NextContinuationToken")


def cdn_200(rel):
    url = CDN + PREFIXE + rel
    req = urllib.request.Request(url, method="GET", headers={"User-Agent": "PearlList-envoi/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            ok = r.status == 200 and (r.headers.get("Content-Type") or "").startswith("image/webp")
            print(("CDN %d " % r.status) + url + ("" if ok else " (type %s)" % r.headers.get("Content-Type")))
            return ok
    except Exception as e:  # noqa: BLE001
        print("CDN ECHEC " + url + " : " + str(e))
        return False


if __name__ == "__main__":
    liste = fichiers()
    if not liste:
        print("aucune image dans " + LOCAL)
        sys.exit(1)
    refus = envoyer(liste)
    n = en_ligne()
    print("EN LIGNE %d / attendus %d" % (n, len(liste)))
    echantillon = [liste[0][0], liste[len(liste) // 2][0], liste[-1][0]]
    cdn = all([cdn_200(rel) for rel in echantillon])
    if refus or n < len(liste) or not cdn:
        print("INCOMPLET")
        sys.exit(1)
    print("TOUT OK")
