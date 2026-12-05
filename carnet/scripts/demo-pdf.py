"""
The PDF of the demonstration (`?demo`): a short, entirely fictional article, written for the Carnet
(no real paper is reproduced). Deterministic (reportlab « invariant »): same bytes on every run, so
the demo notes keep matching it. Prints the boxes of a few passages, for the demo notes.

    python3 scripts/demo-pdf.py
"""
import json
import math
from reportlab import rl_config

rl_config.invariant = 1
from reportlab.lib.pagesizes import A4  # noqa: E402
from reportlab.lib.utils import simpleSplit  # noqa: E402
from reportlab.pdfgen import canvas  # noqa: E402

W, H = A4
OUT = "public/demo/Bernard2017.pdf"
M = 62  # margins
BODY = ("Times-Roman", 10.5, 14)
marks = {}

c = canvas.Canvas(OUT, pagesize=A4)
c.setTitle("A unified model for the linear behaviour of a family of materials (fictional)")
c.setAuthor("C. Bernard, L. Moreau (fictional authors)")
page = 1
y = H - M


def new_page():
    global page, y
    c.setFont("Helvetica", 8)
    c.drawCentredString(W / 2, 30, f"Journal of Materials Studies (fictional) — demonstration document of the Carnet — {page}")
    c.showPage()
    page += 1
    y = H - M


def para(text, font=BODY, width=W - 2 * M, mark=None, gap=6):
    global y
    name, size, lead = font
    lines = simpleSplit(text, name, size, width)
    if y - lead * len(lines) < 60:
        new_page()
    c.setFont(name, size)
    for line in lines:
        c.drawString(M, y - size, line)
        if mark:
            for key, phrase in mark.items():
                if phrase in line:
                    x0 = M + c.stringWidth(line[: line.index(phrase)], name, size)
                    w = c.stringWidth(phrase, name, size)
                    marks.setdefault(key, {"page": page, "boxes": []})["boxes"].append(
                        [round(x0 / W, 4), round((y - size * 1.05) / -H + 1, 4) if False else round((H - y) / H, 4), round(w / W, 4), round(lead / H, 4)]
                    )
        y -= lead
    y -= gap


def heading(text):
    global y
    y -= 4
    if y - 15 < 60:
        new_page()
    # An entry of the PDF's outline (« Sommaire » in the reader), pointing at the heading.
    key = f"h{len(marks)}-{page}-{int(y)}"
    c.bookmarkPage(key, fit="XYZ", top=y)
    c.addOutlineEntry(text, key, level=0)
    para(text, ("Helvetica-Bold", 11.5, 15), gap=4)


para("A unified model for the linear behaviour of a family of materials", ("Helvetica-Bold", 17, 21), gap=8)
para("C. Bernard, L. Moreau", ("Helvetica", 11, 14), gap=2)
para("Fictional laboratory of materials, Somewhere — this article is invented for the demonstration of the Carnet.", ("Helvetica-Oblique", 9, 12), gap=14)
heading("Abstract")
para(
    "We propose a single model describing the linear behaviour of a family of materials over a wide range of "
    "temperatures and frequencies. The model combines two springs, two parabolic elements and one dashpot. "
    "Its seven constants are obtained from one series of complex modulus tests. The model reproduces the "
    "measured norms within four percent and the phase angles within one degree on the twelve materials tested.",
    mark={"abstract": "The model combines two springs, two parabolic elements and one dashpot."},
)
heading("1. Introduction")
para(
    "Materials of this family show a behaviour that depends at the same time on the temperature and on the "
    "loading frequency. Engineers need a description that is simple enough to be used in design, and rich enough "
    "to follow the tests from the coldest to the warmest conditions. Several models exist, but each one was "
    "fitted on a narrow range, and none was checked against both the norm and the phase angle of the modulus."
)
para(
    "The aim of this work is to give one model, with few constants, that holds over the whole range of the tests, "
    "and to show how its constants can be found quickly from a standard series of measurements.",
    mark={"aim": "to give one model, with few constants, that holds over the whole range of the tests"},
)
heading("2. Materials and method")
para(
    "Twelve materials were tested in tension-compression on cylindrical specimens, at eleven temperatures from "
    "-20 to 40 degrees and six frequencies from 0.1 to 10 Hz. The strain amplitude was kept below fifty microstrains "
    "so that the behaviour remains linear. Each test was repeated on two specimens.",
    mark={"method": "The strain amplitude was kept below fifty microstrains"},
)
para(
    "The constants are fitted by least squares on the norm and on the phase angle together, with a weight that "
    "gives the same importance to both. The shift factors follow a law with two constants for each material."
)
heading("3. The model")
para(
    "The model is written in the frequency domain. With the reduced pulsation w, the complex modulus reads:"
)
para("E*(w) = E0 + (Einf - E0) / (1 + d (i w tau)^(-k) + (i w tau)^(-h) + (i w beta tau)^(-1))", ("Courier", 10, 14), gap=8)
para(
    "where E0 and Einf are the static and glassy moduli, k and h the exponents of the parabolic elements, d a "
    "balance constant, beta the weight of the dashpot and tau a characteristic time that depends on the temperature."
)
new_page()
heading("4. Results")
para(
    "Figure 1 shows the master curve of one material at the reference temperature of 15 degrees. The model follows "
    "the measured points over nine decades of reduced frequency. On the twelve materials, the mean gap on the norm "
    "is 3.8 percent and the mean gap on the phase angle is 0.7 degree.",
    mark={"result": "is 3.8 percent"},
)
# Figure 1: a master curve (drawn, not an image).
fx, fy, fw, fh = M + 40, y - 230, W - 2 * M - 80, 200
c.setStrokeColorRGB(0.2, 0.2, 0.2)
c.rect(fx, fy, fw, fh)
c.setFont("Helvetica", 8)
for i in range(10):
    xx = fx + fw * i / 9
    c.line(xx, fy, xx, fy + 3)
    c.drawCentredString(xx, fy - 10, f"1e{i - 5}")
c.drawCentredString(fx + fw / 2, fy - 22, "Reduced frequency (Hz)")
c.saveState()
c.translate(fx - 28, fy + fh / 2)
c.rotate(90)
c.drawCentredString(0, 0, "|E*| (MPa)")
c.restoreState()
c.setStrokeColorRGB(0.12, 0.47, 0.71)
c.setLineWidth(1.6)
pts = []
for i in range(91):
    t = i / 90
    lw = -5 + 9 * t
    e = 50 + 35000 / (1 + 10 ** (-0.55 * (lw - 0.2)))
    pts.append((fx + fw * t, fy + fh * math.log10(e / 30) / math.log10(40000 / 30)))
p = c.beginPath()
p.moveTo(*pts[0])
for q in pts[1:]:
    p.lineTo(*q)
c.drawPath(p)
c.setFillColorRGB(0.85, 0.37, 0.05)
for q in pts[3::7]:
    c.circle(q[0], q[1] + (3 if int(q[0]) % 2 else -3), 2.2, fill=1, stroke=0)
c.setFillColorRGB(0, 0, 0)
marks["figure"] = {"page": page, "boxes": [[round((fx - 34) / W, 4), round((H - fy - fh - 6) / H, 4), round((fw + 44) / W, 4), round((fh + 34) / H, 4)]]}
y = fy - 34
para("Figure 1. Master curve of material M3 at 15 degrees: tests (points) and model (line).", ("Helvetica-Oblique", 9, 12), gap=10)
heading("5. Discussion")
para(
    "The model needs only seven constants, but they are not independent: k and h move together, and a series that "
    "does not reach the coldest temperatures leaves Einf poorly known. Only two specimens were tested per "
    "material, which is not enough to separate the scatter of the material from the error of the model.",
    mark={"limit": "Only two specimens were tested per"},
)
para(
    "The model does not describe the behaviour beyond the linear range, nor fatigue. It should be used as a basis "
    "for these effects, not in their place."
)
heading("6. Conclusion")
para(
    "One model with seven constants describes the linear behaviour of the twelve materials over the whole range of "
    "the tests. Its constants are found from a standard series in a few minutes. Future work will extend it to "
    "large strains and to the low-temperature cracking tests.",
    mark={"conclusion": "Its constants are found from a standard series in a few minutes."},
)
heading("References (fictional)")
para("Martin A., Bernard C., Petit J., Roux S. (2019). From small samples to full-scale structures: a review. Journal of Materials Studies.", ("Times-Roman", 9, 12))
para("Dubois M., Martin A., Leroy P. (2021). Restrained specimen tests at low temperature. Experimental Mechanics Letters.", ("Times-Roman", 9, 12))
new_page()
c.save()
print(json.dumps(marks, indent=1))
