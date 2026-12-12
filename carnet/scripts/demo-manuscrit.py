"""
The manuscript of the demonstration (`?demo`, page Manuscrits → Thèse (démonstration)): a short,
entirely fictional excerpt of a thesis as Word writes it, and its PDF export, for the « PDF » and
« Figures » tabs. Five figures with Word captions (SEQ fields): a curve sharp enough for a journal
(300 dpi at its printed size), a photograph that is not (about 180 dpi), a diagram in SVG with
its PNG preview as Word keeps it, an Excel chart pasted with its data (`word/charts/chart1.xml`
and its workbook in `word/embeddings/`, 0.83.0), a curve made by the campaign's Python script; and
a table, which is not a figure. Deterministic, small.

    python3 scripts/demo-manuscrit.py
"""
import io
import math
import zipfile

from PIL import Image, ImageDraw, ImageFilter, ImageFont
from reportlab import rl_config

rl_config.invariant = 1
from reportlab.lib.pagesizes import A4  # noqa: E402
from reportlab.lib.utils import ImageReader, simpleSplit  # noqa: E402
from reportlab.pdfgen import canvas  # noqa: E402

OUT = "public/demo/These_demonstration"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
EMU = 360000  # per cm


def font(size):
    try:
        return ImageFont.truetype(FONT, size)
    except OSError:
        return ImageFont.load_default(size=size)


# ---- The images -----------------------------------------------------------------------------------


def master_curve():
    """Figure 1: a master curve, 1417 × 945 px, printed 12 × 8 cm → 300 dpi."""
    w, h = 1417, 945
    im = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = 190, 60, w - 50, h - 130
    d.rectangle([x0, y0, x1, y1], outline="black", width=3)
    for k in range(1, 8):
        x = x0 + (x1 - x0) * k / 8
        d.line([x, y1, x, y1 - 14], fill="black", width=3)
        y = y1 - (y1 - y0) * k / 8
        d.line([x0, y, x0 + 14, y], fill="black", width=3)

    def curve(shift, colour):
        pts = []
        for i in range(200):
            t = i / 199
            x = x0 + (x1 - x0) * t
            v = 1 / (1 + math.exp(-(t - 0.5 - shift) * 9))
            pts.append((x, y1 - (y1 - y0) * (0.06 + 0.86 * v)))
        d.line(pts, fill=colour, width=6)
        for p in pts[::22]:
            d.ellipse([p[0] - 9, p[1] - 9, p[0] + 9, p[1] + 9], outline=colour, width=4)

    curve(-0.08, (31, 119, 180))
    curve(0.08, (214, 39, 40))
    f = font(40)
    d.text(((x0 + x1) / 2, h - 60), "Fréquence réduite (Hz)", fill="black", font=f, anchor="mm")
    label = Image.new("RGB", (360, 60), "white")
    ImageDraw.Draw(label).text((180, 30), "|E*| (MPa)", fill="black", font=f, anchor="mm")
    im.paste(label.rotate(90, expand=True), (40, int((y0 + y1) / 2 - 180)))
    d.text((x0 + 40, y0 + 30), "● 15 °C   ● 30 °C", fill=(80, 80, 80), font=font(34))
    out = io.BytesIO()
    im.convert("P", palette=Image.ADAPTIVE, colors=8).save(out, "PNG", optimize=True)
    return out.getvalue()


def specimen_photo():
    """Figure 2: a « photograph » of a specimen, 709 × 472 px, printed 10 × 6.66 cm → 180 dpi."""
    w, h = 709, 472
    im = Image.new("RGB", (w, h), (190, 186, 178))
    d = ImageDraw.Draw(im)
    for i in range(h):
        g = 170 + int(40 * i / h)
        d.line([0, i, w, i], fill=(g, g - 4, g - 12))
    d.rounded_rectangle([250, 40, 460, 430], radius=18, fill=(58, 56, 54))
    for k in range(140):
        x = 260 + (k * 37) % 190
        y = 55 + (k * 53) % 360
        r = 4 + (k * 7) % 9
        c = 90 + (k * 29) % 80
        d.ellipse([x - r, y - r, x + r, y + r], fill=(c, c - 6, c - 14))
    d.rectangle([230, 20, 480, 44], fill=(150, 150, 155))
    d.rectangle([230, 426, 480, 450], fill=(150, 150, 155))
    d.line([262, 236, 448, 248], fill=(20, 20, 20), width=3)
    im = im.filter(ImageFilter.GaussianBlur(1.2))
    out = io.BytesIO()
    im.save(out, "JPEG", quality=55, optimize=True)
    return out.getvalue()


SVG = """<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240" viewBox="0 0 420 240" font-family="sans-serif" font-size="14">
<rect width="420" height="240" fill="#fff"/>
<rect x="40" y="30" width="200" height="180" fill="none" stroke="#1f77b4" stroke-width="3" stroke-dasharray="8 5"/>
<text x="48" y="22" fill="#1f77b4">Enceinte thermique</text>
<rect x="125" y="70" width="30" height="100" fill="#555"/>
<rect x="110" y="56" width="60" height="14" fill="#999"/><rect x="110" y="170" width="60" height="14" fill="#999"/>
<line x1="140" y1="56" x2="140" y2="36" stroke="#000" stroke-width="3"/>
<line x1="270" y1="120" x2="380" y2="120" stroke="#d62728" stroke-width="3"/>
<polygon points="380,112 396,120 380,128" fill="#d62728"/>
<text x="325" y="108" text-anchor="middle">Force mesurée</text>
<text x="140" y="228" text-anchor="middle">Éprouvette</text>
</svg>
"""


def svg_preview():
    """The PNG Word keeps beside an SVG (shown by older versions)."""
    im = Image.new("RGB", (420, 240), "white")
    d = ImageDraw.Draw(im)
    f = font(14)
    for k in range(0, 200, 13):
        d.line([40 + k, 30, 40 + min(k + 8, 200), 30], fill=(31, 119, 180), width=3)
        d.line([40 + k, 210, 40 + min(k + 8, 200), 210], fill=(31, 119, 180), width=3)
    for k in range(0, 180, 13):
        d.line([40, 30 + k, 40, 30 + min(k + 8, 180)], fill=(31, 119, 180), width=3)
        d.line([240, 30 + k, 240, 30 + min(k + 8, 180)], fill=(31, 119, 180), width=3)
    d.text((48, 22), "Enceinte thermique", fill=(31, 119, 180), font=f, anchor="ls")
    d.rectangle([125, 70, 155, 170], fill=(85, 85, 85))
    d.rectangle([110, 56, 170, 70], fill=(153, 153, 153))
    d.rectangle([110, 170, 170, 184], fill=(153, 153, 153))
    d.line([140, 56, 140, 36], fill="black", width=3)
    d.line([270, 120, 380, 120], fill=(214, 39, 40), width=3)
    d.polygon([(380, 112), (396, 120), (380, 128)], fill=(214, 39, 40))
    d.text((325, 102), "Force mesurée", fill="black", font=f, anchor="mm")
    d.text((140, 224), "Éprouvette", fill="black", font=f, anchor="mm")
    out = io.BytesIO()
    im.convert("P", palette=Image.ADAPTIVE, colors=8).save(out, "PNG", optimize=True)
    return out.getvalue(), im


# The values of the Excel chart (figure 4): |E*| at 10 Hz from the campaign's table (pythonDemo.ts).
CHART_T = [-10, 0, 10, 20, 30, 40]
CHART_E = [29718, 23477, 15529, 8266, 3282, 990]
# Figure 5: σ(T) of trials 3 and 4, as sigma_t.py draws it (campagnes/serie-a/figures/sigma-t.svg).
SIGMA_T = [-15 + i * 0.5 for i in range(41)]


def sigma(t, k):
    return k * max(0.0, -t) ** 1.6 / 30


def sigma_curve():
    """Figure 5: σ(T), 1063 × 709 px, printed 9 × 6 cm → 300 dpi."""
    w, h = 1063, 709
    im = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = 150, 40, w - 40, h - 110
    d.line([x0, y0, x0, y1, x1, y1], fill="black", width=3)
    for colour, k in (((31, 119, 180), 1.0), ((255, 127, 14), 0.9)):
        pts = [(x0 + (x1 - x0) * i / 40, y1 - (y1 - y0) * sigma(t, k) / 3.6) for i, t in enumerate(SIGMA_T)]
        d.line(pts, fill=colour, width=6)
    f = font(36)
    d.text(((x0 + x1) / 2, h - 50), "T (°C)", fill="black", font=f, anchor="mm")
    label = Image.new("RGB", (300, 56), "white")
    ImageDraw.Draw(label).text((150, 28), "σ (MPa)", fill="black", font=f, anchor="mm")
    im.paste(label.rotate(90, expand=True), (30, int((y0 + y1) / 2 - 150)))
    d.text((x0 + 40, y0 + 20), "E3", fill=(31, 119, 180), font=f)
    d.text((x0 + 40, y0 + 64), "E4", fill=(255, 127, 14), font=f)
    out = io.BytesIO()
    im.convert("P", palette=Image.ADAPTIVE, colors=16).save(out, "PNG", optimize=True)
    return out.getvalue()


PNG1 = master_curve()
JPG2 = specimen_photo()
PNG3, _ = svg_preview()
PNG5 = sigma_curve()

# ---- The Word file ------------------------------------------------------------------------------------

NS = (
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
    'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
)


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def p(text, style=None):
    ppr = f'<w:pPr><w:pStyle w:val="{style}"/></w:pPr>' if style else ""
    return f'<w:p>{ppr}<w:r><w:t xml:space="preserve">{esc(text)}</w:t></w:r></w:p>'


def caption(label, n, text):
    seq = f" SEQ {label} \\* ARABIC "
    return (
        '<w:p><w:pPr><w:pStyle w:val="Lgende"/></w:pPr>'
        f'<w:r><w:t xml:space="preserve">{label} </w:t></w:r>'
        '<w:r><w:fldChar w:fldCharType="begin"/></w:r>'
        f'<w:r><w:instrText xml:space="preserve">{seq}</w:instrText></w:r>'
        '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
        f"<w:r><w:t>{n}</w:t></w:r>"
        '<w:r><w:fldChar w:fldCharType="end"/></w:r>'
        f'<w:r><w:t xml:space="preserve"> : {esc(text)}</w:t></w:r></w:p>'
    )


def picture(n, rid, w_cm, h_cm, name, alt, svg_rid=None):
    ext = (
        '<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}">'
        f'<asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="{svg_rid}"/>'
        "</a:ext></a:extLst>"
        if svg_rid
        else ""
    )
    cx, cy = round(w_cm * EMU), round(h_cm * EMU)
    return (
        '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing>'
        f'<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="{cx}" cy="{cy}"/>'
        f'<wp:docPr id="{n}" name="{name}" descr="{esc(alt)}"/>'
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
        f'<pic:pic><pic:nvPicPr><pic:cNvPr id="{n}" name="{name}"/><pic:cNvPicPr/></pic:nvPicPr>'
        f'<pic:blipFill><a:blip r:embed="{rid}">{ext}</a:blip><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
        f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>'
        "</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>"
    )


def chart_frame(n, rid, w_cm, h_cm, name, alt):
    """An Excel chart in the text (`c:chart`), as Word writes one pasted with its data."""
    cx, cy = round(w_cm * EMU), round(h_cm * EMU)
    return (
        '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing>'
        f'<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="{cx}" cy="{cy}"/>'
        f'<wp:docPr id="{n}" name="{name}" descr="{esc(alt)}"/>'
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">'
        f'<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="{rid}"/>'
        "</a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>"
    )


def cell(t):
    return f"<w:tc><w:tcPr><w:tcW w:w=\"2400\" w:type=\"dxa\"/></w:tcPr>{p(t)}</w:tc>"


TEXT = {
    "intro": "Les chaussées aéronautiques subissent des charges bien plus lourdes que les chaussées routières, "
    "mais beaucoup moins de passages. Ce chapitre rassemble ce que l'on sait du comportement des enrobés "
    "bitumineux dans ces conditions (texte fictif, écrit pour la démonstration du Carnet).",
    "contexte": "Le module complexe d'un enrobé dépend de la température et de la fréquence de sollicitation. "
    "Les mesures faites à plusieurs températures se rassemblent en une seule courbe, dite maîtresse, "
    "par translation le long de l'axe des fréquences (figure 1).",
    "basse": "À basse température, l'enrobé se contracte ; empêché de le faire, il se fissure. L'essai de retrait "
    "empêché reproduit ce mécanisme sur une éprouvette cylindrique (figure 2), placée dans une enceinte "
    "dont la température baisse régulièrement (figure 3).",
    "tableau": "Le tableau 1 résume les conditions des essais. Le module mesuré à 10 Hz chute avec la "
    "température (figure 4) ; la contrainte thermique des essais 3 et 4 croît quand elle baisse (figure 5).",
    "theorie": "Le cadre théorique reprend le modèle 2S2P1D, ses sept constantes et leur sens physique.",
}
CAPTIONS = [
    "Courbe maîtresse du module complexe à 15 °C et 30 °C",
    "Éprouvette après un essai de retrait empêché",
    "Schéma de l'essai de retrait empêché",
    "Module |E*| mesuré à 10 Hz en fonction de la température",
    "Contrainte thermique σ(T) des essais E3 et E4",
]

body = "".join(
    [
        p("Chapitre 1 – État de l'art", "Titre1"),
        p(TEXT["intro"]),
        p("1.1 Contexte", "Titre2"),
        p(TEXT["contexte"]),
        picture(1, "rId11", 12, 8, "Image 1", "Courbe maîtresse"),
        caption("Figure", 1, CAPTIONS[0]),
        p("1.2 Comportement à basse température", "Titre2"),
        p(TEXT["basse"]),
        picture(2, "rId12", 10, 10 * 472 / 709, "Image 2", "Photographie de l'éprouvette"),
        caption("Figure", 2, CAPTIONS[1]),
        picture(3, "rId13", 11, 11 * 240 / 420, "Image 3", "Schéma de l'essai", svg_rid="rId14"),
        caption("Figure", 3, CAPTIONS[2]),
        p(TEXT["tableau"]),
        chart_frame(4, "rId15", 12, 7.5, "Graphique 4", "Module à 10 Hz"),
        caption("Figure", 4, CAPTIONS[3]),
        picture(5, "rId16", 9, 6, "Image 5", "Contrainte thermique des essais 3 et 4"),
        caption("Figure", 5, CAPTIONS[4]),
        caption("Tableau", 1, "Conditions des essais"),
        "<w:tbl><w:tblPr><w:tblStyle w:val=\"Grilledutableau\"/><w:tblW w:w=\"0\" w:type=\"auto\"/></w:tblPr>"
        + "".join(f"<w:tr>{cell(a)}{cell(b)}</w:tr>" for a, b in [("Température", "+5 à −30 °C"), ("Vitesse", "−10 °C/h"), ("Éprouvettes", "3 par enrobé")])
        + "</w:tbl>",
        p("Chapitre 2 – Cadre théorique", "Titre1"),
        p("2.1 Hypothèses", "Titre2"),
        p(TEXT["theorie"]),
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>',
    ]
)

STYLES = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles {NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="200"/><w:jc w:val="left"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Titre2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:jc w:val="left"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Lgende"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:spacing w:after="240"/><w:jc w:val="center"/></w:pPr><w:rPr><w:i/><w:sz w:val="20"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="Grilledutableau"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style>
</w:styles>
"""

CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Default Extension="png" ContentType="image/png"/>
<Default Extension="jpeg" ContentType="image/jpeg"/>
<Default Extension="svg" ContentType="image/svg+xml"/>
<Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>
<Override PartName="/word/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>
"""

RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>
"""

IMG = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image"
DOC_RELS = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rId11" Type="{IMG}" Target="media/image1.png"/>
<Relationship Id="rId12" Type="{IMG}" Target="media/image2.jpeg"/>
<Relationship Id="rId13" Type="{IMG}" Target="media/image3.png"/>
<Relationship Id="rId14" Type="{IMG}" Target="media/image4.svg"/>
<Relationship Id="rId15" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="charts/chart1.xml"/>
<Relationship Id="rId16" Type="{IMG}" Target="media/image5.png"/>
</Relationships>
"""

CORE = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>Thèse (démonstration)</dc:title><dc:creator>Démonstration du Carnet</dc:creator>
<dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-10T18:02:00Z</dcterms:modified>
</cp:coreProperties>
"""


CHART_REF = "Feuil1"


def chart_xml():
    """A line chart of |E*| at 10 Hz, its values cached as Word keeps them, its data in the workbook."""
    cat = "".join(f'<c:pt idx="{i}"><c:v>{t}</c:v></c:pt>' for i, t in enumerate(CHART_T))
    val = "".join(f'<c:pt idx="{i}"><c:v>{e}</c:v></c:pt>' for i, e in enumerate(CHART_E))
    n = len(CHART_T)

    def title(text):
        return (
            "<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:r>"
            f"<a:t>{esc(text)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val=\"0\"/></c:title>"
        )

    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" '
        'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<c:lang val="fr-FR"/><c:chart>'
        + title("|E*| à 10 Hz")
        + '<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>'
        '<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>'
        '<c:ser><c:idx val="0"/><c:order val="0"/>'
        f'<c:tx><c:strRef><c:f>{CHART_REF}!$B$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>|E*| (MPa)</c:v></c:pt></c:strCache></c:strRef></c:tx>'
        '<c:marker><c:symbol val="circle"/><c:size val="5"/></c:marker>'
        f'<c:cat><c:numRef><c:f>{CHART_REF}!$A$2:$A${n + 1}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="{n}"/>{cat}</c:numCache></c:numRef></c:cat>'
        f'<c:val><c:numRef><c:f>{CHART_REF}!$B$2:$B${n + 1}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="{n}"/>{val}</c:numCache></c:numRef></c:val>'
        '<c:smooth val="0"/></c:ser><c:marker val="1"/><c:axId val="101"/><c:axId val="102"/></c:lineChart>'
        '<c:catAx><c:axId val="101"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>'
        + title("Température (°C)")
        + '<c:numFmt formatCode="General" sourceLinked="1"/><c:tickLblPos val="nextTo"/><c:crossAx val="102"/><c:crosses val="autoZero"/></c:catAx>'
        '<c:valAx><c:axId val="102"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/>'
        + title("|E*| (MPa)")
        + '<c:numFmt formatCode="General" sourceLinked="1"/><c:tickLblPos val="nextTo"/><c:crossAx val="101"/><c:crosses val="autoZero"/></c:valAx>'
        '</c:plotArea><c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/></c:chart>'
        '<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>'
    )


CHART_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" Target="../embeddings/Microsoft_Excel_Worksheet.xlsx"/>
</Relationships>
"""


def workbook():
    """The chart's workbook (a minimal .xlsx Excel opens), written by hand: same bytes every time."""
    rows = [("Température (°C)", "|E*| (MPa)")] + list(zip(CHART_T, CHART_E))

    def c(ref, v):
        if isinstance(v, str):
            return f'<c r="{ref}" t="inlineStr"><is><t>{esc(v)}</t></is></c>'
        return f'<c r="{ref}"><v>{v}</v></c>'

    sheet = "".join(f'<row r="{i + 1}">{c(f"A{i + 1}", a)}{c(f"B{i + 1}", b)}</row>' for i, (a, b) in enumerate(rows))
    files = [
        ("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
         '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
         '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
         '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
        ("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
         '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
        ("xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
         'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Feuil1" sheetId="1" r:id="rId1"/></sheets></workbook>'),
        ("xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
         '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
        ("xl/worksheets/sheet1.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
         f"<sheetData>{sheet}</sheetData></worksheet>"),
    ]
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        for name, data in files:
            info = zipfile.ZipInfo(name, date_time=(2026, 12, 10, 18, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data.encode(), compresslevel=9)
    return out.getvalue()


def write_docx():
    parts = [
        ("[Content_Types].xml", CONTENT_TYPES.encode(), zipfile.ZIP_DEFLATED),
        ("_rels/.rels", RELS.encode(), zipfile.ZIP_DEFLATED),
        ("docProps/core.xml", CORE.encode(), zipfile.ZIP_DEFLATED),
        ("word/document.xml", f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document {NS}><w:body>{body}</w:body></w:document>'.encode(), zipfile.ZIP_DEFLATED),
        ("word/styles.xml", STYLES.encode(), zipfile.ZIP_DEFLATED),
        ("word/_rels/document.xml.rels", DOC_RELS.encode(), zipfile.ZIP_DEFLATED),
        ("word/media/image1.png", PNG1, zipfile.ZIP_STORED),
        ("word/media/image2.jpeg", JPG2, zipfile.ZIP_STORED),
        ("word/media/image3.png", PNG3, zipfile.ZIP_STORED),
        ("word/media/image4.svg", SVG.encode(), zipfile.ZIP_DEFLATED),
        ("word/media/image5.png", PNG5, zipfile.ZIP_STORED),
        ("word/charts/chart1.xml", chart_xml().encode(), zipfile.ZIP_DEFLATED),
        ("word/charts/_rels/chart1.xml.rels", CHART_RELS.encode(), zipfile.ZIP_DEFLATED),
        ("word/embeddings/Microsoft_Excel_Worksheet.xlsx", workbook(), zipfile.ZIP_STORED),
    ]
    with zipfile.ZipFile(OUT + ".docx", "w") as z:
        for name, data, how in parts:
            info = zipfile.ZipInfo(name, date_time=(2026, 12, 10, 18, 2, 0))
            info.compress_type = how
            z.writestr(info, data, compresslevel=9)


# ---- The PDF exported from Word ---------------------------------------------------------------------

W, H = A4
M = 2.5 * 72 / 2.54
CM = 72 / 2.54


def vector_curve(c, x, y, w, h):
    """Figure 1 as lines, the same as the image of the Word file."""
    k = w / 1417
    X = lambda px: x + px * k  # noqa: E731
    Y = lambda py: y + h - py * k  # noqa: E731
    x0, y0, x1, y1 = 190, 60, 1417 - 50, 945 - 130
    c.setLineWidth(1)
    c.rect(X(x0), Y(y1), (x1 - x0) * k, (y1 - y0) * k)
    for colour, shift in (((31, 119, 180), -0.08), ((214, 39, 40), 0.08)):
        c.setStrokeColorRGB(*[v / 255 for v in colour])
        c.setLineWidth(1.6)
        path = c.beginPath()
        for i in range(120):
            t = i / 119
            v = 1 / (1 + math.exp(-(t - 0.5 - shift) * 9))
            px, py = x0 + (x1 - x0) * t, y1 - (y1 - y0) * (0.06 + 0.86 * v)
            (path.moveTo if i == 0 else path.lineTo)(X(px), Y(py))
        c.drawPath(path)
    c.setStrokeColorRGB(0, 0, 0)
    c.setFont("Helvetica", 8)
    c.drawCentredString(X((x0 + x1) / 2), Y(h / k - 50), "Fréquence réduite (Hz)")
    c.saveState()
    c.translate(X(80), Y((y0 + y1) / 2))
    c.rotate(90)
    c.drawCentredString(0, 0, "|E*| (MPa)")
    c.restoreState()
    c.drawString(X(x0 + 40), Y(y0 + 60), "15 °C (bleu)   30 °C (rouge)")


def vector_diagram(c, x, y, k):
    """Figure 3 as lines, the same as its SVG (420 × 240)."""
    X = lambda px: x + px * k  # noqa: E731
    Y = lambda py: y + (240 - py) * k  # noqa: E731
    c.setStrokeColorRGB(31 / 255, 119 / 255, 180 / 255)
    c.setLineWidth(1.5)
    c.setDash(4, 2.5)
    c.rect(X(40), Y(210), 200 * k, 180 * k)
    c.setDash()
    c.setFillColorRGB(0.33, 0.33, 0.33)
    c.rect(X(125), Y(170), 30 * k, 100 * k, stroke=0, fill=1)
    c.setFillColorRGB(0.6, 0.6, 0.6)
    c.rect(X(110), Y(70), 60 * k, 14 * k, stroke=0, fill=1)
    c.rect(X(110), Y(184), 60 * k, 14 * k, stroke=0, fill=1)
    c.setStrokeColorRGB(0, 0, 0)
    c.line(X(140), Y(56), X(140), Y(36))
    c.setStrokeColorRGB(214 / 255, 39 / 255, 40 / 255)
    c.line(X(270), Y(120), X(380), Y(120))
    c.setFillColorRGB(214 / 255, 39 / 255, 40 / 255)
    p = c.beginPath()
    p.moveTo(X(380), Y(112))
    p.lineTo(X(396), Y(120))
    p.lineTo(X(380), Y(128))
    p.close()
    c.drawPath(p, stroke=0, fill=1)
    c.setFillColorRGB(31 / 255, 119 / 255, 180 / 255)
    c.setFont("Helvetica", 7)
    c.drawString(X(48), Y(22), "Enceinte thermique")
    c.setFillColorRGB(0, 0, 0)
    c.drawCentredString(X(325), Y(108), "Force mesurée")
    c.drawCentredString(X(140), Y(228), "Éprouvette")
    c.setStrokeColorRGB(0, 0, 0)


def vector_chart(c, x, y, w, h):
    """Figure 4 as Word exports the chart: axes, the line and its points."""
    x0, y0 = x + 1.4 * CM, y + 1.1 * CM
    pw, ph = w - 1.8 * CM, h - 1.8 * CM
    c.setLineWidth(0.8)
    c.line(x0, y0, x0, y0 + ph)
    c.line(x0, y0, x0 + pw, y0)
    c.setFont("Helvetica", 7)
    for k in range(5):
        v = 30000 * k / 4
        yy = y0 + ph * k / 4
        c.drawRightString(x0 - 3, yy - 2, f"{int(v)}")
    pts = []
    for i, (t, e) in enumerate(zip(CHART_T, CHART_E)):
        xx = x0 + pw * (i + 0.5) / len(CHART_T)
        pts.append((xx, y0 + ph * e / 30000))
        c.drawCentredString(xx, y0 - 9, str(t))
    c.setStrokeColorRGB(68 / 255, 114 / 255, 196 / 255)
    c.setLineWidth(1.6)
    path = c.beginPath()
    for i, (px, py) in enumerate(pts):
        (path.moveTo if i == 0 else path.lineTo)(px, py)
    c.drawPath(path)
    c.setFillColorRGB(68 / 255, 114 / 255, 196 / 255)
    for px, py in pts:
        c.circle(px, py, 1.8, stroke=0, fill=1)
    c.setFillColorRGB(0, 0, 0)
    c.setStrokeColorRGB(0, 0, 0)
    c.setFont("Helvetica-Bold", 8)
    c.drawCentredString(x + w / 2, y + h - 8, "|E*| à 10 Hz")
    c.setFont("Helvetica", 7)
    c.drawCentredString(x0 + pw / 2, y + 2, "Température (°C)")


def write_pdf():
    c = canvas.Canvas(OUT + ".pdf", pagesize=A4)
    c.setTitle("Thèse (démonstration)")
    c.setAuthor("Démonstration du Carnet")
    state = {"y": H - M, "page": 1}

    def new_page():
        c.setFont("Times-Roman", 9)
        c.drawCentredString(W / 2, 36, str(state["page"]))
        c.showPage()
        state["page"] += 1
        state["y"] = H - M

    def need(h):
        if state["y"] - h < M:
            new_page()

    def para(text, name="Times-Roman", size=11, lead=15, gap=7, centre=False):
        lines = simpleSplit(text, name, size, W - 2 * M)
        need(lead * len(lines))
        c.setFont(name, size)
        for line in lines:
            if centre:
                c.drawCentredString(W / 2, state["y"] - size, line)
            else:
                c.drawString(M, state["y"] - size, line)
            state["y"] -= lead
        state["y"] -= gap

    def heading(text, level):
        state["y"] -= 10 if level == 1 else 4
        para(text, "Times-Bold", 16 if level == 1 else 13, 20 if level == 1 else 17, 6)
        key = f"h{state['page']}-{int(state['y'])}"
        c.bookmarkPage(key, fit="XYZ", top=state["y"] + 30)
        c.addOutlineEntry(text, key, level=level - 1)

    def image(reader, w_cm, h_cm):  # noqa: E306
        w, h = w_cm * CM, h_cm * CM
        need(h + 30)
        c.drawImage(reader, (W - w) / 2, state["y"] - h, w, h)
        state["y"] -= h + 8

    def legend(text):
        para(text, "Times-Italic", 10, 13, 12, centre=True)

    heading("Chapitre 1 – État de l'art", 1)
    para(TEXT["intro"])
    heading("1.1 Contexte", 2)
    para(TEXT["contexte"])
    # Figures 1 and 3 drawn as lines (as Word exports a curve), figure 2 the photograph: the PDF stays light.
    need(8 * CM + 30)
    vector_curve(c, (W - 12 * CM) / 2, state["y"] - 8 * CM, 12 * CM, 8 * CM)
    state["y"] -= 8 * CM + 8
    legend(f"Figure 1 : {CAPTIONS[0]}")
    heading("1.2 Comportement à basse température", 2)
    para(TEXT["basse"])
    image(ImageReader(io.BytesIO(JPG2)), 10, 10 * 472 / 709)
    legend(f"Figure 2 : {CAPTIONS[1]}")
    need(11 * 240 / 420 * CM + 30)
    vector_diagram(c, (W - 11 * CM) / 2, state["y"] - 11 * 240 / 420 * CM, 11 * CM / 420)
    state["y"] -= 11 * 240 / 420 * CM + 8
    legend(f"Figure 3 : {CAPTIONS[2]}")
    para(TEXT["tableau"])
    need(7.5 * CM + 30)
    vector_chart(c, (W - 12 * CM) / 2, state["y"] - 7.5 * CM, 12 * CM, 7.5 * CM)
    state["y"] -= 7.5 * CM + 8
    legend(f"Figure 4 : {CAPTIONS[3]}")
    image(ImageReader(io.BytesIO(PNG5)), 9, 6)
    legend(f"Figure 5 : {CAPTIONS[4]}")
    legend("Tableau 1 : Conditions des essais")
    rows = [("Température", "+5 à -30 °C"), ("Vitesse", "-10 °C/h"), ("Éprouvettes", "3 par enrobé")]
    need(3 * 18 + 10)
    x0, cw = (W - 2 * 4.2 * CM) / 2, 4.2 * CM
    c.setFont("Times-Roman", 11)
    for i, (a, b) in enumerate(rows):
        y = state["y"] - 18 * (i + 1)
        c.rect(x0, y, cw, 18)
        c.rect(x0 + cw, y, cw, 18)
        c.drawString(x0 + 5, y + 5, a)
        c.drawString(x0 + cw + 5, y + 5, b)
    state["y"] -= 3 * 18 + 16
    new_page()
    heading("Chapitre 2 – Cadre théorique", 1)
    heading("2.1 Hypothèses", 2)
    para(TEXT["theorie"])
    c.setFont("Times-Roman", 9)
    c.drawCentredString(W / 2, 36, str(state["page"]))
    c.save()


write_docx()
write_pdf()
print("ok", OUT + ".docx", OUT + ".pdf")
