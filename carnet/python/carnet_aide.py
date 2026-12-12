"""Aide de l'éditeur Python du Carnet (Python du navigateur, Pyodide) — pas pour VS Code.

Propositions, paramètres d'un appel et documentation d'un nom, avec jedi (chargé à la première
demande), et la vérification de la syntaxe avant d'exécuter. Les variables du dernier lancement
du script (``carnet_lanceur``) servent à mieux connaître ``ax``, ``df``… Chaque fonction rend
du JSON. Testé sous CPython (``npm run test:python``), la partie jedi seulement s'il est installé.
"""

from __future__ import annotations

import json
import os
import re
import sys
import warnings

DEPOT = os.environ.get("CARNET_DEPOT", "/depot")
MAX_PROPOSITIONS = 150
MAX_DOC = 6000


def _espace(chemin: str) -> dict:
    """Les variables du dernier lancement de ce script (vide s'il n'a pas tourné)."""
    lanceur = sys.modules.get("carnet_lanceur")
    espace = getattr(lanceur, "espace_du_script", None)
    return (espace(chemin) if espace else None) or {}


def _script(code: str, chemin: str):
    import jedi

    fichier = f"{DEPOT}/{chemin}" if chemin else None
    dossier = os.path.dirname(fichier) if fichier else DEPOT
    projet = jedi.Project(DEPOT, added_sys_path=[DEPOT, dossier], smart_sys_path=False, load_unsafe_extensions=False)
    return jedi.Interpreter(code, [_espace(chemin)], path=fichier, project=projet)


def _ligne_seule(code: str, ligne: int, chemin: str):
    """La ligne seule, avec les variables du dernier lancement : quand jedi ne devine pas le type
    d'une variable dans le code (``x = np.linspace(…)``), il le lit sur l'objet lui-même."""
    if not _espace(chemin):
        return None
    lignes = code.split("\n")
    return _script(lignes[ligne - 1] if 0 < ligne <= len(lignes) else "", chemin)


def prechauffer(code: str = "", chemin: str = "") -> str:
    """Charge jedi et prépare les modules importés par le script (la première proposition coûte quelques secondes)."""
    _script("import os\nos.pa", "").complete(2, 5)
    noms = re.findall(r"^[ \t]*import[ \t]+([\w.]+)(?:[ \t]+as[ \t]+(\w+))?", code, re.M)
    for module, alias in noms[:4]:
        nom = alias or module.split(".")[0]
        texte = f"{code}\n{nom}."
        _script(texte, chemin).complete(texte.count("\n") + 1, len(nom) + 1)
    return "{}"


def completer(code: str, ligne: int, colonne: int, chemin: str = "") -> str:
    """Les propositions à la position (ligne depuis 1, colonne en caractères) ; ``more`` : liste coupée."""
    tout = _script(code, chemin).complete(ligne, colonne)
    if not tout:
        seule = _ligne_seule(code, ligne, chemin)
        tout = seule.complete(1, colonne) if seule else []
    out = [{"name": c.name, "type": c.type} for c in tout[:MAX_PROPOSITIONS]]
    return json.dumps({"items": out, "more": len(tout) > MAX_PROPOSITIONS}, ensure_ascii=False)


def _signatures(nom) -> list[str]:
    vus, out = set(), []
    try:
        for s in nom.get_signatures():
            t = s.to_string()
            if t not in vus:
                vus.add(t)
                out.append(t)
    except Exception:  # noqa: BLE001 — jedi peut échouer sur un objet compilé
        pass
    return out[:4]


def _doc(nom) -> dict:
    try:
        doc = nom.docstring(raw=True)
    except Exception:  # noqa: BLE001
        doc = ""
    return {
        "name": nom.name,
        "full": nom.full_name or "",
        "type": nom.type,
        "signatures": _signatures(nom),
        "doc": (doc or "")[:MAX_DOC],
        "module": nom.module_name or "",
    }


def detailler(code: str, ligne: int, colonne: int, chemin: str, nom: str) -> str:
    """La documentation d'une proposition (celle qui est choisie dans la liste)."""
    tout = _script(code, chemin).complete(ligne, colonne)
    if not any(c.name == nom for c in tout):
        seule = _ligne_seule(code, ligne, chemin)
        tout = seule.complete(1, colonne) if seule else []
    for c in tout:
        if c.name == nom:
            return json.dumps(_doc(c), ensure_ascii=False)
    return "null"


def documenter(code: str, ligne: int, colonne: int, chemin: str = "") -> str:
    """La documentation du nom à la position (survol, F1), ou ``null``."""
    s = _script(code, chemin)
    noms = s.help(ligne, colonne) or s.infer(ligne, colonne)
    seule = None if noms else _ligne_seule(code, ligne, chemin)
    if seule:
        noms = seule.help(1, colonne) or seule.infer(1, colonne)
    for n in noms:
        if n.type == "keyword" and not n.docstring(raw=True):
            continue
        return json.dumps(_doc(n), ensure_ascii=False)
    return "null"


def parametres(code: str, ligne: int, colonne: int, chemin: str = "") -> str:
    """L'appel en cours : nom, paramètres (des variantes, sans doublon), le paramètre tapé."""
    out, vus = [], set()
    signatures = _script(code, chemin).get_signatures(ligne, colonne)
    if not signatures:
        seule = _ligne_seule(code, ligne, chemin)
        signatures = seule.get_signatures(1, colonne) if seule else []
    doc = ""
    for s in signatures:
        params = [p.to_string() for p in s.params]
        cle = tuple(params)
        if cle in vus:
            continue
        vus.add(cle)
        if not out:
            try:
                doc = s.docstring(raw=True)
            except Exception:  # noqa: BLE001
                doc = ""
        out.append({"name": s.name, "params": params, "index": s.index, "doc": doc[:1500] if not out else ""})
    return json.dumps({"signatures": out[:4], "variants": len(out)}, ensure_ascii=False)


def verifier(code: str, chemin: str = "script.py") -> str:
    """La première erreur de syntaxe (ligne, colonne, message), ou ``null`` : sans rien exécuter."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            compile(code, chemin, "exec", dont_inherit=True)
    except SyntaxError as e:
        return json.dumps({"line": e.lineno or 1, "column": e.offset or 0, "message": e.msg, "type": type(e).__name__}, ensure_ascii=False)
    except (ValueError, OverflowError) as e:  # octet nul, nombre trop grand…
        return json.dumps({"line": 1, "column": 0, "message": str(e), "type": type(e).__name__}, ensure_ascii=False)
    return "null"
