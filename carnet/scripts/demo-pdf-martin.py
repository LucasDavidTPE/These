"""
The second PDF of the demonstration (`?demo`): a short review, entirely fictional, written for the
Carnet (no real paper is reproduced), so that two articles can be read side by side. Deterministic
(reportlab « invariant »). Prints the boxes of the passages of the demo notes on BIB-002.

    python3 scripts/demo-pdf-martin.py
"""
import json
from reportlab import rl_config

rl_config.invariant = 1
from reportlab.lib.pagesizes import A4  # noqa: E402
from reportlab.lib.utils import simpleSplit  # noqa: E402
from reportlab.pdfgen import canvas  # noqa: E402

W, H = A4
OUT = "public/demo/Martin2019.pdf"
M = 62
BODY = ("Times-Roman", 10.5, 14)
marks = {}

c = canvas.Canvas(OUT, pagesize=A4)
c.setTitle("From small samples to full-scale structures: a review (fictional)")
c.setAuthor("A. Martin, C. Bernard, J. Petit, S. Roux (fictional authors)")
page = 1
y = H - M


def new_page():
    global page, y
    c.setFont("Helvetica", 8)
    c.drawCentredString(W / 2, 30, f"Journal of Materials Studies (fictional) — demonstration document of the Carnet — {page}")
    c.showPage()
    page += 1
    y = H - M


def para(text, font=BODY, mark=None, gap=6):
    global y
    name, size, lead = font
    lines = simpleSplit(text, name, size, W - 2 * M)
    if y - lead * len(lines) < 60:
        new_page()
    c.setFont(name, size)
    for line in lines:
        c.drawString(M, y - size, line)
        for key, phrase in (mark or {}).items():
            if phrase in line:
                x0 = M + c.stringWidth(line[: line.index(phrase)], name, size)
                w = c.stringWidth(phrase, name, size)
                marks[key] = {"page": page, "boxes": [[round(x0 / W, 4), round((H - y) / H, 4), round(w / W, 4), round(lead / H, 4)]]}
        y -= lead
    y -= gap


def heading(text):
    global y
    y -= 4
    if y - 15 < 60:
        new_page()
    key = f"h{page}-{int(y)}"
    c.bookmarkPage(key, fit="XYZ", top=y)
    c.addOutlineEntry(text, key, level=0)
    para(text, ("Helvetica-Bold", 11.5, 15), gap=4)


SECTIONS = [
    (
        "1. Introduction",
        [
            "Pavement materials are tested on specimens a few centimetres wide, while the structures they are made for "
            "are several metres wide and tens of centimetres thick. The step from one to the other is taken every day "
            "in design, most often without being discussed.",
            "This review gathers what is known about that step: what changes between the laboratory and the structure, "
            "which tests carry over well, and where the gap is still open.",
        ],
    ),
    (
        "2. Scope of the review",
        [
            "We read eighty-four studies published over twenty years that compare a property measured in the laboratory "
            "with the same property measured or back-calculated in a structure. Studies on unbound layers are left aside.",
            "Each study was sorted by material, test, scale of the structure and climate. The sorting grid is given in "
            "the appendix so that the reader can extend it.",
        ],
    ),
    (
        "3. Why the scale matters",
        [
            "Small samples do not see the same boundary conditions as the structure. A specimen glued between two caps "
            "is held at both ends, while a layer is held by the layers around it and by friction.",
            "The temperature field is also different: a specimen is cooled evenly in a chamber, whereas a layer is cooled "
            "from its surface, with a gradient that changes through the night.",
        ],
        {"boundary": "Small samples do not see the same boundary conditions as the structure."},
    ),
    (
        "4. Stiffness",
        [
            "Stiffness is the property most often compared. In most studies, the modulus of the layer and the modulus of "
            "the specimen agree within the scatter of the tests once the temperature and the loading time are matched.",
            "The agreement is weaker for thin layers and for layers that have aged in place, where the binder near the "
            "surface no longer behaves as the binder of the core.",
        ],
    ),
    (
        "5. Fatigue",
        [
            "Fatigue lives measured on specimens are much shorter than those seen on roads. A shift factor of ten to "
            "several hundred is applied in design, and its value depends on the method more than on the material.",
            "Healing during rest periods and the spread of the load through the structure explain part of the shift, "
            "but no study separates the two effects on the same material.",
        ],
    ),
    (
        "6. Thermal cracking",
        [
            "Restrained specimen tests at low temperature give a fracture temperature and a stress curve. In the field, "
            "cracks appear at temperatures close to the laboratory ones for thick layers, and later for thin layers.",
            "The cooling rate used in the laboratory, ten degrees per hour, is much faster than in the field. Its effect "
            "on the fracture temperature is small in the few studies that varied it.",
        ],
    ),
    (
        "7. Comparing both scales",
        [
            "Few studies compare both scales on the same material. Most compare a laboratory mix with a road built years "
            "earlier with a similar but not identical mix, which mixes the effect of the scale with that of the material.",
            "The studies that do use one material share a design: specimens cut from the structure itself, tested at the "
            "same temperatures as the field measurements.",
        ],
        {"few": "Few studies compare both scales on the same material."},
    ),
    (
        "8. Back-calculation",
        [
            "In the field, moduli are not measured but back-calculated from deflections under a falling weight. The result "
            "depends on the layer thicknesses assumed, on the model of the structure and on the temperature taken.",
            "An error of ten percent on the thickness of the upper layer gives an error of twenty to thirty percent on "
            "its back-calculated modulus.",
        ],
    ),
    (
        "9. A worked comparison",
        [
            "The modulus back-calculated on the track was about 20 percent lower than in the laboratory. The gap fell to "
            "eight percent when the temperature inside the layer, measured by probes, was used instead of the surface one.",
            "The rest of the gap is within the uncertainty of the back-calculation and of the thicknesses measured on cores.",
        ],
        {"track": "The modulus back-calculated on the track was about 20 percent lower than in the laboratory."},
    ),
    (
        "10. Ageing in place",
        [
            "Ageing changes the material of the structure but not the specimen made from fresh mix. Studies that compare "
            "both after several winters find a stiffer and more brittle material near the surface.",
            "Laboratory ageing procedures reproduce part of this change; their link to years in the field is still argued.",
        ],
    ),
    (
        "11. Cores from the structure",
        [
            "Specimens were cored from the track after two winters of traffic. Their modulus was higher than that of the "
            "specimens made at construction, and their fracture temperature two degrees warmer.",
            "Cores are the most direct link between both scales. We recommend that every comparison includes them.",
        ],
        {"cores": "Specimens were cored from the track after two winters of traffic."},
    ),
]

para("From small samples to full-scale structures: a review", ("Helvetica-Bold", 17, 21), gap=8)
para("A. Martin, C. Bernard, J. Petit, S. Roux", ("Helvetica", 11, 14), gap=2)
para("Fictional laboratory of materials, Somewhere — this article is invented for the demonstration of the Carnet.", ("Helvetica-Oblique", 9, 12), gap=14)
for i, section in enumerate(SECTIONS):
    title, paragraphs = section[0], section[1]
    mark = section[2] if len(section) > 2 else {}
    if i:
        new_page()
    heading(title)
    for k, text in enumerate(paragraphs):
        para(text, mark=mark if k == 0 else None)
new_page()
c.save()
print(json.dumps(marks, indent=1))
