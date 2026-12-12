"""Carnet : l'outil Python des scripts de la thèse (un seul fichier, sans dépendance).

Dans un script rangé dans le dépôt du Carnet (par exemple
``campagnes/ma-campagne/scripts/sigma_T.py``) ::

    import carnet

    chemin = carnet.donnees("essais:ma-campagne/E3/E3.steps.tracking.csv")
    # ... lire, calculer, tracer avec matplotlib ...
    carnet.figure(fig, "sigma-T", titre="σ(T), essais 3 et 4")
    carnet.essai("E3", etat="rupture à −24,1 °C", validite="valide")   # la fiche de l'essai
    carnet.note("Dépouillement E3", "Pente de la partie linéaire : 1,8 MPa/°C.")  # carnet de bord
    carnet.envoyer()   # tout part vers le Carnet (git add, commit, push)

La figure est enregistrée en SVG dans ``campagnes/<campagne>/figures/``, avec à côté un
petit fichier ``.json`` : le script et la ligne qui l'ont produite, la date, le PC, les
données utilisées. Le Carnet la montre dans la campagne (PC et téléphone), avec un lien
qui rouvre le script dans VS Code à la bonne ligne.

Les données brutes restent où elles sont (clé USB, disque) : une « racine » par PC dit où.
À faire une fois sur chaque PC ::

    python carnet.py racine essais "E:\\"
    python carnet.py racine recherche "C:\\Users\\moi\\Recherche"
    python carnet.py racines          # voir les racines de ce PC
    python carnet.py verifier         # dépôt trouvé ? racines présentes ?
"""

from __future__ import annotations

import datetime as _dt
import hashlib
import inspect
import json
import os
import platform
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

__all__ = ["donnees", "figure", "note", "essai", "envoyer", "racines", "definir_racine", "depot"]

MARQUE = ".carnet.json"
TAILLE_MAX_SVG = 2 * 1024 * 1024

_utilisees: list[str] = []
_produits: list[Path] = []


# ---- Où sommes-nous --------------------------------------------------------------------


def _fichier_appelant() -> Path | None:
    """Le script qui appelle le Carnet (le premier cadre hors de ce module)."""
    ici = Path(__file__).resolve()
    for cadre in inspect.stack()[1:]:
        f = cadre.filename
        if f.startswith("<"):
            continue
        p = Path(f).resolve()
        if p != ici:
            return p
    return None


def _ligne_appelante() -> int | None:
    ici = Path(__file__).resolve()
    for cadre in inspect.stack()[1:]:
        if not cadre.filename.startswith("<") and Path(cadre.filename).resolve() != ici:
            return cadre.lineno
    return None


def depot(depart: Path | None = None) -> Path:
    """Le dossier du dépôt du Carnet sur ce PC (celui qui contient ``.carnet.json``).

    Cherche en remontant depuis le script (ou depuis ``depart``). Sert à ranger ou relire de
    petits fichiers à côté des scripts, avec un chemin qui marche sur les deux PC.

    Dans le Carnet : ``/depot``, la copie du dépôt dans Python (les scripts et ``carnet.py``).

    Exemple ::

        tableau = carnet.depot() / "campagnes" / "serie-a" / "resultats.csv"
    """
    debut = depart or _fichier_appelant() or Path.cwd()
    debut = debut if debut.is_dir() else debut.parent
    for p in [debut, *debut.parents]:
        if (p / MARQUE).exists():
            return p
    raise FileNotFoundError(
        f"Dépôt du Carnet introuvable au-dessus de {debut} (pas de fichier {MARQUE}). "
        "Le script doit être rangé dans le dossier du dépôt cloné sur ce PC."
    )


# ---- Racines des données (propres à chaque PC) -----------------------------------------


def _fichier_racines() -> Path:
    return Path(os.environ.get("CARNET_RACINES") or Path.home() / ".carnet" / "racines.json")


def racines() -> dict[str, str]:
    """Les racines de ce PC : nom → dossier, par exemple ``{"essais": "E:/"}``.

    Une racine dit où sont les données brutes sur ce PC (clé USB, disque, OneDrive). Elles sont
    rangées dans ``~/.carnet/racines.json`` et se règlent une fois par PC avec
    ``python carnet.py racine <nom> "<dossier>"``.

    Exemple ::

        for nom, dossier in carnet.racines().items():
            print(nom, "→", dossier)
    """
    f = _fichier_racines()
    if not f.exists():
        return {}
    try:
        brut = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return {str(k): str(v) for k, v in brut.items()} if isinstance(brut, dict) else {}


def definir_racine(nom: str, dossier: str) -> None:
    """Dit où est une racine sur ce PC (comme ``python carnet.py racine <nom> "<dossier>"``).

    À faire une fois par PC ; c'est gardé dans ``~/.carnet/racines.json``. En général, on le fait
    plutôt dans le terminal de VS Code que dans un script.

    Exemple ::

        carnet.definir_racine("essais", "E:/")
    """
    f = _fichier_racines()
    f.parent.mkdir(parents=True, exist_ok=True)
    r = racines()
    r[nom] = dossier
    f.write_text(json.dumps(r, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def donnees(reference: str) -> Path:
    """Le chemin, sur ce PC, d'un fichier de données désigné par « racine:chemin ».

    La racine (``essais``, ``recherche``…) dit où sont les données brutes sur ce PC : le même
    script marche sur les deux PC et sur le téléphone. Sans « : », le chemin part du dépôt
    (petites données rangées avec les scripts). Le fichier est noté dans la fiche des figures
    produites ensuite. Erreur claire si la racine est inconnue ou le fichier absent.

    Exemple ::

        chemin = carnet.donnees("essais:serie-a/E3/E3.csv")
        df = pd.read_csv(chemin, sep=";")
    """
    if ":" in reference and not re.match(r"^[A-Za-z]:[\\/]", reference):
        nom, rel = reference.split(":", 1)
        r = racines()
        if nom not in r:
            raise FileNotFoundError(
                f"Racine « {nom} » inconnue sur ce PC. Une fois pour toutes : "
                f'python carnet.py racine {nom} "<dossier>"   (racines connues : {", ".join(r) or "aucune"})'
            )
        chemin = Path(r[nom]) / rel
        if not chemin.exists():
            raise FileNotFoundError(f"{reference} : {chemin} n'existe pas (la clé USB est-elle branchée ?)")
    else:
        chemin = depot() / reference
        if not chemin.exists():
            raise FileNotFoundError(f"{reference} : {chemin} n'existe pas.")
    if reference not in _utilisees:
        _utilisees.append(reference)
    return chemin


# ---- Figures ---------------------------------------------------------------------------


def _slug(texte: str) -> str:
    ascii_ = unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-z0-9]+", "-", ascii_.lower()).strip("-")
    return s[:60].strip("-") or "figure"


def _campagne_du_script(script: Path, racine: Path) -> str | None:
    try:
        parts = script.relative_to(racine).parts
    except ValueError:
        return None
    return parts[1] if len(parts) > 2 and parts[0] == "campagnes" else None


def figure(fig, nom: str, titre: str = "", campagne: str | None = None, png: bool = False) -> Path:
    """Enregistre une figure matplotlib en SVG, avec sa fiche, pour qu'elle apparaisse dans le Carnet.

    La figure va dans ``campagnes/<campagne>/figures/<nom>.svg`` (la campagne du script, sinon
    ``figures/``), avec à côté un ``.json`` : le script et la ligne qui l'ont produite, la date,
    le PC, les données lues. Une figure du même nom est remplacée (l'ancienne reste dans
    l'historique). ``titre`` : le titre montré dans le Carnet ; ``campagne`` : une autre
    campagne que celle du script ; ``png=True`` : un PNG en plus (pour une présentation).

    Exemple ::

        fig, ax = plt.subplots()
        ax.plot(T, sigma)
        carnet.figure(fig, "sigma-T", titre="σ(T), essais 3 et 4")
    """
    script = _fichier_appelant()
    ligne = _ligne_appelante()
    racine = depot(script)
    slug = campagne or (_campagne_du_script(script, racine) if script else None)
    dossier = racine / "campagnes" / slug / "figures" if slug else racine / "figures"
    dossier.mkdir(parents=True, exist_ok=True)
    base = _slug(nom)
    svg = dossier / f"{base}.svg"

    rel_script = script.relative_to(racine).as_posix() if script and racine in script.parents else (str(script) if script else "")
    quand = _dt.datetime.now().replace(microsecond=0)
    meta_svg = {"Title": titre or nom, "Date": quand.isoformat(), "Creator": "Carnet", "Source": rel_script}
    try:
        fig.savefig(svg, format="svg", metadata=meta_svg)
    except TypeError:
        fig.savefig(svg, format="svg")
    if png:
        fig.savefig(dossier / f"{base}.png", format="png", dpi=200)

    empreinte = hashlib.sha1(script.read_bytes()).hexdigest() if script and script.exists() else ""
    info = {
        "titre": titre or nom,
        "script": rel_script,
        "ligne": ligne,
        "date": quand.isoformat(),
        "poste": platform.node(),
        "python": platform.python_version(),
        "donnees": list(_utilisees),
        "empreinteScript": empreinte,
        "commande": f"python {rel_script}" if rel_script else "",
    }
    (dossier / f"{base}.json").write_text(json.dumps(info, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    _produits.extend([svg, dossier / f"{base}.json"] + ([dossier / f"{base}.png"] if png else []))

    taille = svg.stat().st_size
    if taille > TAILLE_MAX_SVG:
        print(
            f"[carnet] {svg.name} pèse {taille / 1e6:.1f} Mo : pour les nuages de points, "
            "ax.plot(..., rasterized=True) allège beaucoup le SVG.",
            file=sys.stderr,
        )
    print(f"[carnet] figure enregistrée : {svg.relative_to(racine).as_posix()}")
    return svg


# ---- Carnet de bord et essais ------------------------------------------------------------


def _slug_carnet(titre: str) -> str:
    """Le même nom de fichier que le Carnet (src/core/text.ts, slugify)."""
    t = titre.replace("œ", "oe").replace("Œ", "OE").replace("æ", "ae").replace("Æ", "AE").replace("ß", "ss")
    ascii_ = unicodedata.normalize("NFD", t)
    ascii_ = "".join(c for c in ascii_ if not ("\u0300" <= c <= "\u036f")).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_).strip("-")
    if len(slug) <= 40:
        return slug
    coupe = slug[:40]
    tiret = coupe.rfind("-")
    return (coupe[:tiret] if tiret > 20 else coupe).rstrip("-")


def _json_carnet(valeur) -> str:
    """Comme le Carnet écrit ses fichiers (JSON indenté de 2, accents gardés)."""
    return json.dumps(valeur, indent=2, ensure_ascii=False) + "\n"


def _dossier_campagne(campagne: str | None) -> tuple[Path, Path]:
    script = _fichier_appelant()
    racine = depot(script)
    slug = campagne or (_campagne_du_script(script, racine) if script else None)
    if not slug:
        raise ValueError("Campagne inconnue : ranger le script dans campagnes/<campagne>/scripts/, ou passer campagne=\"…\".")
    return racine, racine / "campagnes" / slug


def note(titre: str, texte: str, campagne: str | None = None, jour: str | None = None) -> Path:
    """Ajoute une note datée au carnet de bord de la campagne (comme « Ajouter » dans le Carnet).

    La note est un petit fichier Markdown dans ``campagnes/<campagne>/notes/``. ``jour`` :
    « AAAA-MM-JJ », aujourd'hui par défaut. Une note du même titre le même jour reçoit un
    suffixe (-2, -3…) : rien n'est écrasé.

    Dans le Carnet : la note va dans le dépôt dès la fin du script.

    Exemple ::

        carnet.note("Dépouillement E3", f"Pente : {pente:.2f} MPa/°C.")
    """
    racine, dossier = _dossier_campagne(campagne)
    jour = jour or _dt.date.today().isoformat()
    base = dossier / "notes" / f"{jour}_{_slug_carnet(titre) or 'note'}"
    chemin = base.with_name(base.name + ".md")
    i = 2
    while chemin.exists():
        chemin = base.with_name(f"{base.name}-{i}.md")
        i += 1
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_text(f"# {titre.strip() or 'Note'}\n\n{texte.strip()}\n", encoding="utf-8")
    _produits.append(chemin)
    print(f"[carnet] note ajoutée : {chemin.relative_to(racine).as_posix()}")
    return chemin


_CHAMPS_ESSAI = {"debut", "fin", "etat", "validite", "motif", "notes", "eprouvette"}


def essai(nom: str, campagne: str | None = None, fiche: dict | None = None, **champs) -> Path:
    """Met à jour la fiche d'un essai (``campagnes/<campagne>/essais/<nom>/essai.json``).

    Champs : ``debut``, ``fin`` (« AAAA-MM-JJ HH:MM:SS »), ``etat``, ``validite``
    (« valide », « ecarte » ou « »), ``motif``, ``notes``, ``eprouvette`` ; ``fiche`` : la fiche
    de l'éprouvette (``vides``, ``vieillissement``, ``fabrication``…). Seuls les champs donnés
    changent : les autres (droites de régression, voie de température…) restent tels quels.

    Dans le Carnet : la fiche va dans le dépôt dès la fin du script.

    Exemple ::

        carnet.essai("E3", etat="rupture à −24,1 °C", validite="valide", fiche={"vides": 4.2})
    """
    inconnus = set(champs) - _CHAMPS_ESSAI
    if inconnus:
        raise ValueError(f"Champ(s) inconnu(s) : {', '.join(sorted(inconnus))}. Possibles : {', '.join(sorted(_CHAMPS_ESSAI))}, fiche.")
    if champs.get("validite") not in (None, "", "valide", "ecarte"):
        raise ValueError("validite : « valide », « ecarte » ou « ».")
    racine, dossier = _dossier_campagne(campagne)
    chemin = dossier / "essais" / nom / "essai.json"
    brut = json.loads(chemin.read_text(encoding="utf-8")) if chemin.exists() else {}
    if not isinstance(brut, dict):
        brut = {}
    for k, v in champs.items():
        brut[k] = v
    if fiche:
        ancienne = brut.get("fiche") if isinstance(brut.get("fiche"), dict) else {}
        brut["fiche"] = {**ancienne, **fiche}
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_text(_json_carnet(brut), encoding="utf-8")
    _produits.append(chemin)
    print(f"[carnet] essai mis à jour : {chemin.relative_to(racine).as_posix()}")
    return chemin


# ---- Envoi -----------------------------------------------------------------------------


def _git(racine: Path, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], cwd=racine, capture_output=True, text=True)


def envoyer(message: str | None = None) -> bool:
    """Envoie vers le dépôt ce que le script a produit (figures, notes, essais) et le script lui-même.

    Fait ``git add``, ``git commit``, ``git pull --rebase`` puis ``git push`` : tout apparaît dans
    le Carnet à la prochaine synchronisation. À mettre à la fin du script. Ne fait jamais échouer
    le script : en cas de souci (pas de réseau, git absent), il explique et rend ``False``.

    Exemple ::

        carnet.envoyer("Courbes σ(T) de la série A")
    """
    script = _fichier_appelant()
    try:
        racine = depot(script)
    except FileNotFoundError as e:
        print(f"[carnet] envoi impossible : {e}", file=sys.stderr)
        return False
    fichiers = [p for p in dict.fromkeys(_produits) if p.exists()]
    if script and script.exists() and racine in script.parents:
        fichiers.append(script)
    if not fichiers:
        print("[carnet] rien à envoyer.")
        return True
    try:
        rels = [p.relative_to(racine).as_posix() for p in fichiers]
        a = _git(racine, "add", "--", *rels)
        if a.returncode:
            raise RuntimeError(a.stderr.strip())
        if _git(racine, "diff", "--cached", "--quiet").returncode == 0:
            print("[carnet] figures déjà à jour dans le dépôt.")
        else:
            nom = script.name if script else "script"
            uniques = list(dict.fromkeys(_produits))
            n_fig = sum(1 for p in uniques if p.suffix == ".svg")
            n_note = sum(1 for p in uniques if p.parent.name == "notes")
            n_essai = sum(1 for p in uniques if p.name == "essai.json")
            parts = [f"{n} {mot}{'s' if n > 1 else ''}" for n, mot in ((n_fig, "figure"), (n_note, "note"), (n_essai, "essai")) if n]
            c = _git(racine, "commit", "-m", message or f"Carnet : {nom} ({', '.join(parts) or 'script'})")
            if c.returncode:
                raise RuntimeError(c.stderr.strip() or c.stdout.strip())
        p = _git(racine, "pull", "--rebase", "--autostash")
        if p.returncode:
            raise RuntimeError(p.stderr.strip())
        s = _git(racine, "push")
        if s.returncode:
            raise RuntimeError(s.stderr.strip())
    except FileNotFoundError:
        print("[carnet] git est introuvable sur ce PC : envoie les figures depuis VS Code (Contrôle de code source).", file=sys.stderr)
        return False
    except RuntimeError as e:
        print(f"[carnet] envoi impossible : {e}\nLes figures sont enregistrées ; envoie-les depuis VS Code.", file=sys.stderr)
        return False
    print("[carnet] envoyé : figures, notes et essais apparaissent dans le Carnet à la prochaine synchronisation.")
    return True


# ---- Ligne de commande -----------------------------------------------------------------


def _main(argv: list[str]) -> int:
    if len(argv) >= 3 and argv[0] == "racine":
        definir_racine(argv[1], argv[2])
        print(f"Racine « {argv[1]} » → {argv[2]} (dans {_fichier_racines()})")
        return 0
    if argv[:1] == ["racines"]:
        r = racines()
        if not r:
            print(f"Aucune racine sur ce PC ({_fichier_racines()}).")
        for k, v in r.items():
            print(f"{k:12} {v}   {'(présent)' if Path(v).exists() else '(absent sur ce PC)'}")
        return 0
    if argv[:1] == ["verifier"]:
        try:
            print(f"Dépôt du Carnet : {depot(Path.cwd())}")
        except FileNotFoundError as e:
            print(e)
        return _main(["racines"])
    print(__doc__)
    return 0 if not argv else 2


if __name__ == "__main__":
    sys.exit(_main(sys.argv[1:]))
