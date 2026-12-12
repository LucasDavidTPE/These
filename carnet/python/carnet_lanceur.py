"""Lanceur des scripts dans le Carnet (Python du navigateur, Pyodide) — pas pour VS Code.

Le Carnet copie le dépôt dans ``/depot`` (les scripts, ``carnet.py``, ``.carnet.json``) et les
données brutes demandées dans ``/donnees/<racine>/<chemin>``, puis appelle ``lancer(script)``.
Le script tourne comme dans VS Code (``python campagnes/x/scripts/s.py``), avec trois différences :

- ``carnet.donnees("essais:…")`` donne ``/donnees/essais/…`` ; un fichier pas encore copié
  arrête le script (``DonneeManquante``) : le Carnet le lit dans le dossier du PC et relance ;
- ``carnet.envoyer()`` n'a rien à faire (le Carnet enregistre les figures, notes et essais) ;
- ``plt.show()`` montre les figures dans la page au lieu d'ouvrir une fenêtre.

Testé sous CPython (``npm run test:python``), sans matplotlib.
"""

from __future__ import annotations

import datetime as _dt
import hashlib
import inspect
import io
import json
import os
import platform
import runpy
import sys
import time
import traceback
from pathlib import Path

DEPOT = os.environ.get("CARNET_DEPOT", "/depot")
DONNEES = os.environ.get("CARNET_DONNEES", "/donnees")


class DonneeManquante(FileNotFoundError):
    """Un fichier de données que le Carnet n'a pas encore copié dans Python."""

    def __init__(self, reference: str):
        super().__init__(f"{reference} : fichier pas encore copié dans le Python du Carnet")
        self.reference = reference


class _ToutesRacines(dict):
    """Toutes les racines existent : ``racine`` → ``/donnees/racine`` (copiées à la demande)."""

    def __contains__(self, nom):
        return True

    def __getitem__(self, nom):
        return f"{DONNEES}/{nom}"


_captures: list[dict] = []
_figures: dict[int, object] = {}
_enregistrees: dict[int, str] = {}
_titres: dict[int, str] = {}
_script = ""
# Les variables du dernier lancement, par script : l'aide de l'éditeur (carnet_aide.py) s'en sert.
_espaces: dict[str, dict] = {}


def espace_du_script(script: str) -> dict | None:
    """Les variables du script à la fin de son dernier lancement (ou là où il s'est arrêté)."""
    return _espaces.get(f"{DEPOT}/{script}")


def _garder_espace(espace: dict) -> None:
    # Un seul script gardé : ses données restent en mémoire jusqu'au lancement suivant.
    _espaces.clear()
    _espaces[_script] = espace


def _espace_de_l_erreur(e: BaseException) -> dict | None:
    tb = e.__traceback__
    trouve = None
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == _script and tb.tb_frame.f_code.co_name == "<module>":
            trouve = tb.tb_frame.f_globals
        tb = tb.tb_next
    return trouve


def _rel(chemin) -> str:
    p = str(chemin).replace("\\", "/")
    return p[len(DEPOT) + 1 :] if p.startswith(DEPOT + "/") else p


def _ligne_du_script() -> int | None:
    f = sys._getframe(1)
    while f is not None:
        if f.f_code.co_filename == _script:
            return f.f_lineno
        f = f.f_back
    return None


def _titre(fig) -> str:
    sup = getattr(fig, "_suptitle", None)
    t = sup.get_text() if sup is not None else ""
    if not t:
        for ax in getattr(fig, "axes", []):
            if ax.get_title():
                return ax.get_title()
    return t


def _meta(titre: str = "") -> dict:
    m = {"Creator": "Carnet", "Source": _rel(_script), "Date": _dt.datetime.now().replace(microsecond=0).isoformat()}
    if titre:
        m["Title"] = titre
    return m


def _svg(fig, titre: str = "") -> str:
    buf = io.StringIO()
    fig.savefig(buf, format="svg", metadata=_meta(titre))
    return buf.getvalue()


def _capturer(fig, ligne: int | None) -> None:
    rang = len(_captures) + 1
    _figures[rang] = fig
    _captures.append({"rang": rang, "titre": _titres.get(id(fig)) or _titre(fig), "svg": _svg(fig), "ligne": ligne, "enregistree": _enregistrees.get(id(fig), "")})


def _preparer_matplotlib() -> None:
    if "matplotlib" not in sys.modules and not _importable("matplotlib"):
        return
    import matplotlib

    matplotlib.use("AGG")
    import matplotlib.pyplot as plt

    plt.close("all")

    def show(*_a, **_k):
        """Dans le Carnet : les figures s'affichent dans la page, à droite du code (« Enregistrer la figure » pour les garder), au lieu d'ouvrir une fenêtre."""
        ligne = _ligne_du_script()
        for n in plt.get_fignums():
            _capturer(plt.figure(n), ligne)
        plt.close("all")

    plt.show = show


def _importable(nom: str) -> bool:
    import importlib.util

    return importlib.util.find_spec(nom) is not None


def _figures_restantes() -> None:
    plt = sys.modules.get("matplotlib.pyplot")
    if plt is None:
        return
    for n in plt.get_fignums():
        _capturer(plt.figure(n), None)
    plt.close("all")


def _oublier_modules() -> None:
    """Les modules du dépôt sont relus à chaque lancement (un module voisin modifié, carnet.py…)."""
    import importlib

    # Pas de .pyc : un fichier réécrit dans la même seconde, de même taille, serait pris pour l'ancien.
    sys.dont_write_bytecode = True
    importlib.invalidate_caches()
    for nom, m in list(sys.modules.items()):
        f = getattr(m, "__file__", None) or ""
        if f.replace("\\", "/").startswith(DEPOT + "/"):
            del sys.modules[nom]


def _preparer_carnet(appareil: str):
    if DEPOT not in sys.path:
        sys.path.insert(0, DEPOT)
    import carnet

    def racines():
        """Dans le Carnet : toutes les racines existent ; leurs dossiers se choisissent sur la page Python ou dans Réglages → Dossiers sur ce PC (téléphone : on choisit les fichiers)."""
        return _ToutesRacines()

    def definir_racine(nom, dossier):
        """Dans le Carnet : sans effet ; le dossier d'une racine se choisit sur la page Python ou dans Réglages → Dossiers sur ce PC."""
        print(f"[carnet] dans le Carnet, le dossier « {nom} » se choisit sur la page Python (ou Réglages → Dossiers sur ce PC).")

    carnet.racines = racines
    carnet.definir_racine = definir_racine
    # Le script qui appelle carnet : ni carnet.py, ni ce lanceur, ni runpy.
    ici = {os.path.abspath(carnet.__file__), os.path.abspath(__file__)}

    def appelant():
        for cadre in inspect.stack()[2:]:
            f = cadre.filename
            if f.startswith("<") or os.path.abspath(f) in ici or os.path.basename(f) == "runpy.py":
                continue
            return Path(f).resolve(), cadre.lineno
        return None, None

    carnet._fichier_appelant = lambda: appelant()[0]
    carnet._ligne_appelante = lambda: appelant()[1]
    origine_donnees = carnet.donnees

    def donnees(reference: str):
        """Dans le Carnet : le fichier est lu dans le dossier de la racine choisi sur ce PC (téléphone : le fichier choisi qui porte ce nom), copié dans Python à la demande, jamais envoyé ; le chemin rendu est ``/donnees/<racine>/<chemin>``."""
        try:
            return origine_donnees(reference)
        except DonneeManquante:
            raise
        except FileNotFoundError:
            raise DonneeManquante(reference) from None

    def envoyer(message=None) -> bool:
        """Dans le Carnet : rien à faire ; figures, notes et essais vont dans le dépôt dès la fin du script (comme après un envoi depuis VS Code)."""
        print("[carnet] dans le Carnet, figures, notes et essais sont enregistrés aussitôt : rien à envoyer.")
        return True

    origine_figure = carnet.figure

    def figure(fig, nom, *args, **kwargs):
        """Dans le Carnet : pareil, et la figure va dans le dépôt dès la fin du script ; elle est aussi montrée dans la page."""
        chemin = origine_figure(fig, nom, *args, **kwargs)
        _enregistrees[id(fig)] = _rel(chemin)
        _titres[id(fig)] = kwargs.get("titre") or (args[0] if args else "") or nom
        return chemin

    donnees.__doc__ = origine_donnees.__doc__
    figure.__doc__ = origine_figure.__doc__
    carnet.donnees = donnees
    carnet.envoyer = envoyer
    carnet.figure = figure
    if appareil:
        platform.node = lambda: appareil
    return carnet


def _instantane() -> dict[str, tuple[float, int]]:
    out = {}
    for racine, dossiers, fichiers in os.walk(DEPOT):
        dossiers[:] = [d for d in dossiers if d != "__pycache__"]
        for f in fichiers:
            p = os.path.join(racine, f)
            st = os.stat(p)
            out[p] = (st.st_mtime_ns, st.st_size)
    return out


def _produits(avant: dict) -> list[dict]:
    out = []
    for p, etat in _instantane().items():
        if avant.get(p) == etat or p == _script:
            continue
        with open(p, "rb") as fh:
            octets = fh.read()
        try:
            texte = octets.decode("utf-8")
        except UnicodeDecodeError:
            texte = None
        out.append({"path": _rel(p), "text": texte, "size": len(octets)})
    return out


def _manquant(e: BaseException) -> str | None:
    """Le fichier à copier, si l'erreur vient d'une donnée absente (« racine:chemin » ou /donnees/…)."""
    vus = set()
    while e is not None and id(e) not in vus:
        vus.add(id(e))
        if isinstance(e, DonneeManquante):
            return e.reference
        if isinstance(e, FileNotFoundError) and isinstance(e.filename, str) and e.filename.replace("\\", "/").startswith(DONNEES + "/"):
            return e.filename.replace("\\", "/")
        e = e.__cause__ or e.__context__
    return None


def _erreur(e: BaseException) -> dict:
    tb = traceback.extract_tb(e.__traceback__)
    # Les cadres du lanceur et de runpy ne disent rien à l'utilisateur.
    cadres = [c for c in tb if not c.filename.startswith("<") and os.path.basename(c.filename) not in ("runpy.py", "carnet_lanceur.py")]
    ligne = None
    for c in cadres:
        if c.filename == _script:
            ligne = c.lineno
    frames = [{"file": _rel(c.filename), "line": c.lineno or 0, "func": c.name, "code": (c.line or "").strip()} for c in cadres]
    if isinstance(e, SyntaxError):
        if e.filename == _script and e.lineno:
            ligne = e.lineno
        if e.filename:
            frames.append({"file": _rel(e.filename), "line": e.lineno or 0, "func": "", "code": (e.text or "").rstrip()})
    lignes = ["Traceback (most recent call last):\n"] if cadres else []
    lignes += traceback.format_list(cadres)
    lignes += traceback.format_exception_only(type(e), e)
    message = e.msg if isinstance(e, SyntaxError) else str(e)
    return {"type": type(e).__name__, "message": message, "line": ligne, "frames": frames, "text": "".join(lignes).replace(DEPOT + "/", "")}


def lancer(script: str, appareil: str = "") -> str:
    """Lance ``script`` (chemin dans le dépôt) ; rend un JSON : erreur, figures, fichiers écrits."""
    global _script
    _script = f"{DEPOT}/{script}"
    _captures.clear()
    _figures.clear()
    _enregistrees.clear()
    _titres.clear()
    _oublier_modules()
    _preparer_matplotlib()
    carnet = _preparer_carnet(appareil)
    avant = _instantane()
    ancien_dossier, ancien_path, ancien_argv = os.getcwd(), list(sys.path), list(sys.argv)
    os.chdir(os.path.dirname(_script))
    sys.path.insert(0, os.path.dirname(_script))
    sys.argv = [_script]
    debut = time.time()
    erreur = None
    manquant = None
    try:
        _garder_espace(runpy.run_path(_script, run_name="__main__"))
    except SystemExit as e:
        if e.code not in (None, 0):
            erreur = {"type": "SystemExit", "message": str(e.code), "line": None, "frames": [], "text": f"SystemExit: {e.code}\n"}
    except BaseException as e:  # noqa: BLE001 — tout est rendu à la page
        manquant = _manquant(e)
        erreur = _erreur(e)
        espace = _espace_de_l_erreur(e)
        if espace is not None:
            _garder_espace(espace)
    finally:
        os.chdir(ancien_dossier)
        sys.path[:] = ancien_path
        sys.argv = ancien_argv
        sys.stdout.flush()
        sys.stderr.flush()
    duree = time.time() - debut
    try:
        _figures_restantes()
    except Exception as e:  # noqa: BLE001
        erreur = erreur or _erreur(e)
    with open(_script, "rb") as fh:
        empreinte = hashlib.sha1(fh.read()).hexdigest()
    return json.dumps(
        {
            "error": erreur,
            "missing": manquant,
            "figures": _captures,
            "products": _produits(avant),
            "donnees": list(getattr(carnet, "_utilisees", [])),
            "empreinte": empreinte,
            "python": platform.python_version(),
            "seconds": round(duree, 2),
        },
        ensure_ascii=False,
    )


def figure_svg(rang: int, titre: str = "") -> str:
    """Le SVG d'une figure montrée, avec son titre dans les métadonnées (« Enregistrer la figure »)."""
    return _svg(_figures[rang], titre)


def figure_png(rang: int, dpi: int = 200) -> bytes:
    buf = io.BytesIO()
    _figures[rang].savefig(buf, format="png", dpi=dpi)
    return buf.getvalue()
