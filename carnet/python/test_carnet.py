"""Tests de carnet.py : python -m unittest discover -s python (depuis carnet/)."""

import json
import os
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

ICI = Path(__file__).resolve().parent


class FausseFigure:
    """Imite une figure matplotlib : savefig écrit un petit SVG."""

    def __init__(self):
        self.metadata = None

    def savefig(self, chemin, format="svg", metadata=None, dpi=None):
        self.metadata = metadata
        Path(chemin).write_text('<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>\n', encoding="utf-8")


def lancer(script: Path, env: dict) -> subprocess.CompletedProcess:
    return subprocess.run([sys.executable, str(script)], capture_output=True, text=True, env={**os.environ, **env})


class TestCarnet(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.racine = Path(self.tmp.name) / "these-carnet"
        (self.racine / "campagnes" / "tsrst-lucas" / "scripts").mkdir(parents=True)
        (self.racine / ".carnet.json").write_text("{}", encoding="utf-8")
        (self.racine / "carnet.py").write_text((ICI / "carnet.py").read_text(encoding="utf-8"), encoding="utf-8")
        self.usb = Path(self.tmp.name) / "USB"
        (self.usb / "tsrst" / "E3").mkdir(parents=True)
        (self.usb / "tsrst" / "E3" / "E3.csv").write_text("t;T\n0;20\n", encoding="utf-8")
        self.env = {"CARNET_RACINES": str(Path(self.tmp.name) / "racines.json"), "PYTHONPATH": str(ICI)}

    def tearDown(self):
        self.tmp.cleanup()

    def ecrire_script(self, corps: str) -> Path:
        s = self.racine / "campagnes" / "tsrst-lucas" / "scripts" / "sigma_T.py"
        entete = textwrap.dedent(
            f"""
            import sys, pathlib
            sys.path.insert(0, str(next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".carnet.json").exists())))
            import carnet
            sys.path.insert(0, {str(ICI)!r})
            from test_carnet import FausseFigure
            """
        )
        s.write_text(entete + textwrap.dedent(corps), encoding="utf-8")
        return s

    def test_racine_puis_donnees_puis_figure(self):
        r = subprocess.run([sys.executable, str(ICI / "carnet.py"), "racine", "essais", str(self.usb)], capture_output=True, text=True, env={**os.environ, **self.env})
        self.assertEqual(r.returncode, 0, r.stderr)
        s = self.ecrire_script(
            """
            p = carnet.donnees("essais:tsrst/E3/E3.csv")
            assert p.read_text(encoding="utf-8").startswith("t;T")
            fig = FausseFigure()
            carnet.figure(fig, "σ(T) essais 3 & 4", titre="σ(T), essais 3 et 4")
            print("META", fig.metadata["Source"])
            """
        )
        r = lancer(s, self.env)
        self.assertEqual(r.returncode, 0, r.stderr)
        svg = self.racine / "campagnes" / "tsrst-lucas" / "figures" / "t-essais-3-4.svg"
        self.assertTrue(svg.exists(), r.stdout)
        info = json.loads(svg.with_suffix(".json").read_text(encoding="utf-8"))
        self.assertEqual(info["titre"], "σ(T), essais 3 et 4")
        self.assertEqual(info["script"], "campagnes/tsrst-lucas/scripts/sigma_T.py")
        self.assertEqual(info["donnees"], ["essais:tsrst/E3/E3.csv"])
        self.assertEqual(info["commande"], "python campagnes/tsrst-lucas/scripts/sigma_T.py")
        self.assertIsInstance(info["ligne"], int)
        self.assertIn("META campagnes/tsrst-lucas/scripts/sigma_T.py", r.stdout)

    def test_note_et_essai(self):
        essai = self.racine / "campagnes" / "tsrst-lucas" / "essais" / "E3" / "essai.json"
        essai.parent.mkdir(parents=True)
        essai.write_text(json.dumps({"eprouvette": "P3", "regressions": [{"panneau": "a", "trace": "b", "de": 1, "a": 2}], "fiche": {"forme": "prisme", "vides": 4.2}}), encoding="utf-8")
        s = self.ecrire_script(
            """
            carnet.note("Dépouillement E3 : pente σ(T)", "Pente : 1,8 MPa/°C.", jour="2026-11-29")
            carnet.note("Dépouillement E3 : pente σ(T)", "Deuxième passage.", jour="2026-11-29")
            carnet.essai("E3", etat="rupture à −24,1 °C", validite="valide", fiche={"vieillissement": "PAV 20 h"})
            carnet.essai("E9", debut="2026-11-29 08:30:00")
            try:
                carnet.essai("E3", couleur="bleu")
            except ValueError as e:
                print("REFUS", e)
            """
        )
        r = lancer(s, self.env)
        self.assertEqual(r.returncode, 0, r.stderr)
        notes = self.racine / "campagnes" / "tsrst-lucas" / "notes"
        # Même nom de fichier et même contenu que « Ajouter » dans le Carnet.
        self.assertEqual((notes / "2026-11-29_depouillement-e3-pente-t.md").read_text(encoding="utf-8"), "# Dépouillement E3 : pente σ(T)\n\nPente : 1,8 MPa/°C.\n")
        self.assertTrue((notes / "2026-11-29_depouillement-e3-pente-t-2.md").exists())
        e3 = json.loads(essai.read_text(encoding="utf-8"))
        self.assertEqual(e3["regressions"], [{"panneau": "a", "trace": "b", "de": 1, "a": 2}])
        self.assertEqual(e3["fiche"], {"forme": "prisme", "vides": 4.2, "vieillissement": "PAV 20 h"})
        self.assertEqual([e3["etat"], e3["validite"], e3["eprouvette"]], ["rupture à −24,1 °C", "valide", "P3"])
        self.assertTrue(essai.read_text(encoding="utf-8").endswith("}\n"))
        self.assertEqual(json.loads((essai.parent.parent / "E9" / "essai.json").read_text(encoding="utf-8")), {"debut": "2026-11-29 08:30:00"})
        self.assertIn("REFUS Champ(s) inconnu(s) : couleur", r.stdout)

    def test_racine_inconnue_explique_quoi_faire(self):
        s = self.ecrire_script('carnet.donnees("essais:x.csv")\n')
        r = lancer(s, self.env)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("python carnet.py racine essais", r.stderr)

    def test_fichier_absent_sur_la_cle(self):
        subprocess.run([sys.executable, str(ICI / "carnet.py"), "racine", "essais", str(self.usb)], env={**os.environ, **self.env}, capture_output=True)
        s = self.ecrire_script('carnet.donnees("essais:tsrst/E9/E9.csv")\n')
        r = lancer(s, self.env)
        self.assertIn("clé USB", r.stderr)

    def test_envoyer_sans_git_ne_plante_pas(self):
        s = self.ecrire_script(
            """
            carnet.figure(FausseFigure(), "f")
            print("RESULTAT", carnet.envoyer())
            """
        )
        r = lancer(s, self.env)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("RESULTAT False", r.stdout)

    def test_envoyer_avec_git(self):
        nu = Path(self.tmp.name) / "distant.git"
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(nu)], check=True)
        g = lambda *a: subprocess.run(["git", *a], cwd=self.racine, capture_output=True, text=True, check=True)
        g("init", "-q", "-b", "main")
        g("config", "user.email", "test@example.com")
        g("config", "user.name", "Test")
        g("add", "-A")
        g("commit", "-q", "-m", "init")
        g("remote", "add", "origin", str(nu))
        g("push", "-q", "-u", "origin", "main")
        s = self.ecrire_script(
            """
            carnet.figure(FausseFigure(), "f", titre="F")
            print("RESULTAT", carnet.envoyer())
            """
        )
        r = lancer(s, self.env)
        self.assertIn("RESULTAT True", r.stdout, r.stderr)
        ls = subprocess.run(["git", "ls-tree", "-r", "--name-only", "main"], cwd=nu, capture_output=True, text=True).stdout
        self.assertIn("campagnes/tsrst-lucas/figures/f.svg", ls)
        self.assertIn("campagnes/tsrst-lucas/figures/f.json", ls)
        self.assertIn("campagnes/tsrst-lucas/scripts/sigma_T.py", ls)

    def test_hors_du_depot(self):
        import carnet

        with self.assertRaises(FileNotFoundError):
            carnet.depot(Path(self.tmp.name))


if __name__ == "__main__":
    unittest.main()
