"""Envoi des textes du segment monde de Pearl List vers S3 (compartiment markerplacemobileapp), sur le serveur.

Usage (dans le venv Django) : python ~/list-menus-monde/s3_monde.py <HASH>
- envoie chaque fichier ~/list-menus-monde/<HASH>/<langue>/{titres.txt,etapes-<j>.txt} vers
  uploads/list-menus/monde/<HASH>/<langue>/<fichier>, JAMAIS par-dessus un objet existant (head_object d'abord) :
  un HASH designe un contenu fige ;
- refuse un fichier dont l'en-tete n'est pas « HASH;N » (titres) ou « HASH;N;j » (etapes).
Sortie : « OK monde/<HASH>/<langue>/<fichier> » pour chaque fichier en ligne (envoye ou deja la), « REFUS ... »,
puis « FIN <n> nouveaux ». Les identifiants viennent des reglages Django et ne sont jamais affiches.
Meme facon d'ecrire dans S3 que ~/list-menus-photos/s3_envoi.py.
"""
import os
import re
import shutil
import sys

APP = "/home/ubuntu/Backend-Marketplace-Python/Marketplace---Pearl-Streets/BackendPython/Marketplace"
DOSSIER = os.path.expanduser("~/list-menus-monde")
BUCKET = "markerplacemobileapp"
PREFIXE = "uploads/list-menus/monde/"
HASH_RE = re.compile(r"^[0-9a-f]{12}$")
LANG_RE = re.compile(r"^[a-z]{2}$")
NOM_RE = re.compile(r"^(titres|etapes-(\d{1,4}))\.txt$")

if len(sys.argv) != 2 or not HASH_RE.match(sys.argv[1]):
    print("Usage : s3_monde.py <HASH de 12 caracteres hexadecimaux>")
    sys.exit(2)
HASH = sys.argv[1]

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


def entete_ok(chemin, nom):
    with open(chemin, "rb") as f:
        tete = f.readline().decode("utf8", "replace").rstrip("\r\n").split(";")
    m = NOM_RE.match(nom)
    if tete[0] != HASH or not tete[1:2] or not tete[1].isdigit():
        return False
    return len(tete) == 3 and tete[2] == m.group(2) if m.group(2) is not None else len(tete) == 2


def main():
    racine = os.path.join(DOSSIER, HASH)
    if not os.path.isdir(racine):
        print("REFUS dossier absent : " + racine)
        return 1
    nouveaux = 0
    refus = 0
    for lang in sorted(os.listdir(racine)):
        d = os.path.join(racine, lang)
        if not LANG_RE.match(lang) or not os.path.isdir(d):
            continue
        for nom in sorted(os.listdir(d)):
            chemin = os.path.join(d, nom)
            rel = HASH + "/" + lang + "/" + nom
            if not NOM_RE.match(nom) or not os.path.isfile(chemin):
                continue
            if not entete_ok(chemin, nom) or os.path.getsize(chemin) > 2 * 1024 * 1024:
                print("REFUS monde/" + rel)
                refus += 1
                continue
            cle = PREFIXE + rel
            if not existe(cle):
                with open(chemin, "rb") as f:
                    s3.put_object(
                        Bucket=BUCKET,
                        Key=cle,
                        Body=f,
                        ContentType="text/plain; charset=utf-8",
                        CacheControl="public, max-age=31536000, immutable",
                    )
                nouveaux += 1
            print("OK monde/" + rel, flush=True)
    if not refus:
        shutil.rmtree(racine, ignore_errors=True)  # en ligne : la copie du serveur ne sert plus
    print("FIN %d nouveaux" % nouveaux)
    return 1 if refus else 0


if __name__ == "__main__":
    sys.exit(main())
