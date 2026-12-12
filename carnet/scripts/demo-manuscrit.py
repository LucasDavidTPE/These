"""
The manuscript of the demonstration (`?demo`, page Manuscrits → Thèse (démonstration)): a short,
entirely fictional excerpt of a thesis as Word writes it, and its PDF export, for the « PDF » and
« Figures » tabs. Three figures with Word captions (SEQ fields): a curve sharp enough for a journal
(300 dpi at its printed size), a photograph that is not (about 180 dpi), a diagram in SVG with
its PNG preview as Word keeps it; and a table, which is not a figure. Deterministic, small.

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


PNG1 = master_curve()
JPG2 = specimen_photo()
PNG3, _ = svg_preview()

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
    "tableau": "Le tableau 1 résume les conditions des essais.",
    "theorie": "Le cadre théorique reprend le modèle 2S2P1D, ses sept constantes et leur sens physique.",
}
CAPTIONS = [
    "Courbe maîtresse du module complexe à 15 °C et 30 °C",
    "Éprouvette après un essai de retrait empêché",
    "Schéma de l'essai de retrait empêché",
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
</Relationships>
"""

CORE = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>Thèse (démonstration)</dc:title><dc:creator>Démonstration du Carnet</dc:creator>
<dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-10T18:02:00Z</dcterms:modified>
</cp:coreProperties>
"""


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
