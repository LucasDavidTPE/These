"""Reference matrices for src/core/qr.test.ts, made with the Python « qrcode » package."""
import json, sys
import qrcode
from qrcode.util import QRData, MODE_8BIT_BYTE
from qrcode.constants import ERROR_CORRECT_L, ERROR_CORRECT_M

cases = [
    ("https://lucas.example/These-versions/#/lectures/BIB-003", "M", 4),
    ("HELLO", "L", 1),
    ("Thèse — état de l'art", "M", 2),
    ("https://example.org/" + "a" * 90, "M", 7),
    ("x" * 180, "M", 9),
    ("y" * 200, "M", 10),
    ("https://example.org/#/lectures/BIB-120", "L", 3),
]
out = []
for text, ecc, ver in cases:
    for mask in range(8):
        q = qrcode.QRCode(version=ver, error_correction=ERROR_CORRECT_L if ecc == "L" else ERROR_CORRECT_M, mask_pattern=mask, border=0)
        q.add_data(QRData(text.encode("utf-8"), mode=MODE_8BIT_BYTE))
        q.make(fit=False)
        rows = ["".join("1" if c else "0" for c in row) for row in q.get_matrix()]
        out.append({"text": text, "ecc": ecc, "mask": mask, "version": ver, "rows": rows})
json.dump(out, open(sys.argv[1], "w"))
