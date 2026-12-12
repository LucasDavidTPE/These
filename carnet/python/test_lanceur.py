"""Tests du lanceur du Carnet (carnet_lanceur.py), sous CPython, sans matplotlib."""

import io
import json
import os
import shutil
import sys
import tempfile
import textwrap
import unittest
from contextlib import redirect_stdout
from pathlib import Path

ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI))

import carnet_lanceur as lanceur  # noqa: E402

ENTETE = """\
import sys, pathlib
sys.path.insert(0, str(next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".carnet.json").exists())))
import carnet
"""


class FausseFigure:
    def savefig(self, chemin, format="svg", metadata=None, dpi=None):
        Path(chemin).write_text('<svg xmlns="http://www.w3.org/2000/svg"/>\n', encoding="utf-8")


class TestLanceur(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.depot = Path(self.tmp) / "depot"
        self.donnees = Path(self.tmp) / "donnees"
        (self.depot / "campagnes" / "serie-a" / "scripts").mkdir(parents=True)
        (self.depot / ".carnet.json").write_text("{}", encoding="utf-8")
        shutil.copy(ICI / "carnet.py", self.depot / "carnet.py")
        self.donnees.mkdir()
        self.anciens = (lanceur.DEPOT, lanceur.DONNEES)
        lanceur.DEPOT, lanceur.DONNEES = str(self.depot), str(self.donnees)
        sys.modules.pop("carnet", None)
        sys.modules["test_lanceur"].FausseFigure = FausseFigure

    def tearDown(self):
        lanceur.DEPOT, lanceur.DONNEES = self.anciens
        sys.modules.pop("carnet", None)
        sys.path[:] = [p for p in sys.path if not p.startswith(self.tmp)]
        shutil.rmtree(self.tmp)

    def script(self, corps, nom="s.py", dossier="campagnes/serie-a/scripts"):
        p = self.depot / dossier / nom
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(textwrap.dedent(corps), encoding="utf-8")
        return f"{dossier}/{nom}"

    def lancer(self, rel):
        sortie = io.StringIO()
        with redirect_stdout(sortie):
            r = json.loads(lanceur.lancer(rel, "PC-TEST"))
        r["stdout"] = sortie.getvalue()
        return r

    def test_figure_dans_la_campagne_et_envoyer(self):
        rel = self.script(ENTETE + 'from test_lanceur import FausseFigure\ncarnet.figure(FausseFigure(), "Courbe σ", titre="σ(T)")\nprint("ok")\nprint(carnet.envoyer())\n')
        r = self.lancer(rel)
        self.assertIsNone(r["error"])
        self.assertIn("ok\n", r["stdout"])
        self.assertIn("rien à envoyer", r["stdout"])
        chemins = {p["path"] for p in r["products"]}
        self.assertEqual(chemins, {"campagnes/serie-a/figures/courbe.svg", "campagnes/serie-a/figures/courbe.json"})
        fiche = json.loads(next(p["text"] for p in r["products"] if p["path"].endswith(".json")))
        self.assertEqual(fiche["script"], rel)
        self.assertEqual(fiche["ligne"], 5)
        self.assertEqual(fiche["poste"], "PC-TEST")
        self.assertEqual(len(r["empreinte"]), 40)

    def test_donnee_manquante_puis_copiee(self):
        rel = self.script(ENTETE + 'p = carnet.donnees("essais:serie-a/E3.csv")\nwith open(p) as f:\n    print(f.read().strip())\n')
        r = self.lancer(rel)
        self.assertEqual(r["missing"], "essais:serie-a/E3.csv")
        (self.donnees / "essais" / "serie-a").mkdir(parents=True)
        (self.donnees / "essais" / "serie-a" / "E3.csv").write_text("t;T\n", encoding="utf-8")
        r = self.lancer(rel)
        self.assertIsNone(r["error"])
        self.assertIsNone(r["missing"])
        self.assertIn("t;T", r["stdout"])
        self.assertEqual(r["donnees"], ["essais:serie-a/E3.csv"])

    def test_chemin_donnees_direct(self):
        rel = self.script(f'open("{self.donnees}/essais/E4.csv")\n', dossier="scripts")
        r = self.lancer(rel)
        self.assertEqual(r["missing"], f"{self.donnees}/essais/E4.csv")

    def test_erreur_avec_sa_ligne(self):
        rel = self.script("a = 1\n\nprint(b)\n", dossier="scripts")
        r = self.lancer(rel)
        e = r["error"]
        self.assertEqual((e["type"], e["line"]), ("NameError", 3))
        self.assertNotIn("runpy", e["text"])
        self.assertIn('scripts/s.py", line 3', e["text"])
        self.assertIsNone(r["missing"])

    def test_erreur_de_syntaxe(self):
        rel = self.script("x = (1,\nprint(x\n", dossier="scripts")
        e = self.lancer(rel)["error"]
        self.assertEqual(e["type"], "SyntaxError")
        self.assertIsNotNone(e["line"])

    def test_module_voisin_relu(self):
        self.script("VALEUR = 1\n", nom="outils.py", dossier="scripts")
        rel = self.script("from outils import VALEUR\nprint(VALEUR)\n", dossier="scripts")
        self.assertIn("1\n", self.lancer(rel)["stdout"])
        self.script("VALEUR = 2\n", nom="outils.py", dossier="scripts")
        self.assertIn("2\n", self.lancer(rel)["stdout"])

    def test_sortie_normale_et_sys_exit(self):
        rel = self.script("import sys\nprint('avant')\nsys.exit(0)\n", dossier="scripts")
        r = self.lancer(rel)
        self.assertIsNone(r["error"])
        rel = self.script("import sys\nsys.exit(3)\n", nom="t.py", dossier="scripts")
        self.assertEqual(self.lancer(rel)["error"]["type"], "SystemExit")

    def test_variables_gardees_pour_l_aide(self):
        rel = self.script("total = 41 + 1\nraise ValueError('x')\nfin = 1\n", dossier="scripts")
        self.lancer(rel)
        espace = lanceur.espace_du_script(rel)
        self.assertEqual(espace["total"], 42)
        self.assertNotIn("fin", espace)
        autre = self.script("y = 2\n", nom="t.py", dossier="scripts")
        self.lancer(autre)
        self.assertEqual(lanceur.espace_du_script(autre)["y"], 2)
        self.assertIsNone(lanceur.espace_du_script(rel))

    def test_definir_racine_sans_effet(self):
        rel = self.script(ENTETE + 'carnet.definir_racine("essais", "E:/")\nprint(carnet.racines()["essais"])\n')
        r = self.lancer(rel)
        self.assertIsNone(r["error"])
        self.assertIn("se choisit sur la page Python", r["stdout"])
        self.assertIn(f"{self.donnees}/essais", r["stdout"])

    def test_dossier_courant_retabli(self):
        avant = os.getcwd()
        self.lancer(self.script("raise ValueError('x')\n", dossier="scripts"))
        self.assertEqual(os.getcwd(), avant)


if __name__ == "__main__":
    unittest.main()
