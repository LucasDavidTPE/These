"""Tests de l'aide de l'éditeur (carnet_aide.py), sous CPython ; la partie jedi s'il est installé."""

import importlib.util
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import carnet_aide as aide  # noqa: E402

JEDI = importlib.util.find_spec("jedi") is not None


class TestVerifier(unittest.TestCase):
    def test_sans_erreur(self):
        self.assertIsNone(json.loads(aide.verifier("x = 1\nprint(x)\n")))

    def test_erreur_et_sa_ligne(self):
        e = json.loads(aide.verifier("x = 1\nif x\n    print(x)\n"))
        self.assertEqual(e["line"], 2)
        self.assertEqual(e["type"], "SyntaxError")
        self.assertTrue(e["message"])

    def test_retrait(self):
        e = json.loads(aide.verifier("def f():\nreturn 1\n"))
        self.assertEqual((e["type"], e["line"]), ("IndentationError", 2))

    def test_rien_n_est_execute_ni_averti(self):
        self.assertIsNone(json.loads(aide.verifier("import os\nos._exit(1)\ns = '\\d'\n")))


@unittest.skipUnless(JEDI, "jedi n'est pas installé (il l'est dans le Python du Carnet)")
class TestJedi(unittest.TestCase):
    def test_completer(self):
        r = json.loads(aide.completer("import os\nos.pa", 2, 5))
        self.assertIn("path", [c["name"] for c in r["items"]])
        self.assertFalse(r["more"])
        self.assertTrue(json.loads(aide.completer("import os\nos.", 2, 3))["more"])

    def test_variables_du_dernier_lancement(self):
        class Objet:
            def methode_rare(self):
                """Doc rare."""

        sys.modules["carnet_lanceur"] = type(sys)("faux_lanceur")
        sys.modules["carnet_lanceur"].espace_du_script = lambda chemin: {"o": Objet()} if chemin == "s.py" else None
        try:
            code = "o = fabrique()\no.methode_r"
            noms = [c["name"] for c in json.loads(aide.completer(code, 2, 11, "s.py"))["items"]]
            self.assertEqual(noms, ["methode_rare"])
            self.assertEqual(json.loads(aide.documenter(code + "are()", 2, 4, "s.py"))["doc"], "Doc rare.")
        finally:
            del sys.modules["carnet_lanceur"]

    def test_prechauffer(self):
        self.assertEqual(aide.prechauffer("import os as o\nimport json\n"), "{}")

    def test_parametres(self):
        r = json.loads(aide.parametres("def f(a, b=2):\n    pass\nf(1, ", 3, 5))
        self.assertEqual(r["signatures"][0]["name"], "f")
        self.assertEqual(r["signatures"][0]["index"], 1)
        self.assertEqual(r["signatures"][0]["params"], ["a", "b=2"])

    def test_documenter(self):
        d = json.loads(aide.documenter('def f():\n    """Ma doc."""\nf', 3, 0))
        self.assertEqual(d["doc"], "Ma doc.")
        self.assertIsNone(json.loads(aide.documenter("x = 1\n\n", 2, 0)))

    def test_detailler(self):
        d = json.loads(aide.detailler("import os\nos.pa", 2, 5, "", "path"))
        self.assertEqual(d["name"], "path")


if __name__ == "__main__":
    unittest.main()
