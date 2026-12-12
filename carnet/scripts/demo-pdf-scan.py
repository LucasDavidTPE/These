"""
The scanned PDF of the demonstration (`?demo`): two pages of a short, entirely fictional French
article from 1988, as a photocopier would give it — images only (black and white, CCITT G4 as real
scans), no text layer. To try the text recognition (OCR) of the reader.

    python3 scripts/demo-pdf-scan.py

Needs Pillow with libtiff (for the G4 compression). Deterministic: same bytes on every run.
"""
import io
import random
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, TiffImagePlugin

OUT = Path(__file__).resolve().parent.parent / "public" / "demo" / "Fournier1988.pdf"
DPI = 150
W, H = round(8.27 * DPI), round(11.69 * DPI)  # A4
PT = DPI / 72


def font(size, bold=False):
    names = ["LiberationSerif-Bold.ttf" if bold else "LiberationSerif-Regular.ttf", "DejaVuSerif-Bold.ttf" if bold else "DejaVuSerif.ttf"]
    for folder in ["/usr/share/fonts/truetype/liberation", "/usr/share/fonts/truetype/dejavu"]:
        for n in names:
            p = Path(folder) / n
            if p.exists():
                return ImageFont.truetype(str(p), round(size * PT))
    raise SystemExit("Police Liberation Serif ou DejaVu Serif introuvable")


TITLE = "Fissuration thermique des enrobés sur chaussées aéronautiques : observations de terrain"
AUTHOR = "P. Fournier (auteur fictif)"
PAGES = [
    [
        ("h", "Résumé"),
        ("p", "Les pistes d'aérodrome présentent, après quelques hivers, des fissures transversales régulièrement espacées. "
              "Cette note décrit les relevés faits sur trois plates-formes et les compare aux températures de surface mesurées."),
        ("h", "1. Introduction"),
        ("p", "La fissuration thermique apparaît lorsque le retrait empêché de la couche de roulement dépasse sa résistance en traction. "
              "Sur une piste, les fissures sont espacées de huit à quinze mètres et traversent toute la largeur de la chaussée."),
        ("p", "Les essais de retrait empêché en laboratoire donnent une température de rupture voisine de moins vingt-deux degrés pour le "
              "liant étudié. Les relevés de terrain permettent de vérifier cette valeur sur des chaussées en service."),
        ("h", "2. Relevés"),
        ("p", "Chaque plate-forme a été parcourue à pied après le dégel. Les fissures ont été repérées, mesurées et photographiées ; "
              "leur ouverture a été suivie pendant deux hivers à l'aide de jauges collées de part et d'autre."),
    ],
    [
        ("h", "3. Résultats"),
        ("p", "L'espacement moyen des fissures transversales est de onze mètres. Il diminue lorsque l'épaisseur des couches bitumineuses "
              "est faible, ce qui confirme le rôle du retrait thermique plutôt que celui du trafic."),
        ("p", "L'ouverture des fissures varie de deux millimètres en été à six millimètres en hiver. Les températures de surface les plus "
              "basses relevées sont de moins dix-neuf degrés, un peu au-dessus de la température de rupture mesurée en laboratoire."),
        ("h", "4. Conclusion"),
        ("p", "Les observations de terrain sont cohérentes avec les essais de retrait empêché. Un enrobé plus souple, ou une couche de "
              "roulement plus épaisse, retarderait l'apparition des premières fissures sur les pistes exposées au froid."),
    ],
]


def page_image(number, blocks):
    img = Image.new("L", (W, H), 255)
    d = ImageDraw.Draw(img)
    margin = round(70 * PT)
    y = round(60 * PT)
    small = font(8)
    d.text((margin, y), "Bulletin de liaison des laboratoires routiers (fictif), n° 158 — novembre 1988", font=small, fill=0)
    y += round(30 * PT)
    if number == 1:
        for line in textwrap.wrap(TITLE, 48):
            d.text((margin, y), line, font=font(16, True), fill=0)
            y += round(22 * PT)
        y += round(6 * PT)
        d.text((margin, y), AUTHOR, font=font(11), fill=0)
        y += round(30 * PT)
    body = font(11)
    for kind, text in blocks:
        if kind == "h":
            y += round(8 * PT)
            d.text((margin, y), text, font=font(12, True), fill=0)
            y += round(20 * PT)
            continue
        for line in textwrap.wrap(text, 78):
            d.text((margin, y), line, font=body, fill=0)
            y += round(15 * PT)
        y += round(6 * PT)
    d.text((W // 2 - 10, H - round(50 * PT)), str(number), font=font(10), fill=0)
    # A photocopy: slightly turned, a few specks of dust.
    img = img.rotate(0.35 if number == 1 else -0.25, resample=Image.BICUBIC, fillcolor=255)
    rnd = random.Random(number)
    d = ImageDraw.Draw(img)
    for _ in range(25):
        x, yy = rnd.randrange(W), rnd.randrange(H)
        d.ellipse((x, yy, x + rnd.randrange(1, 3), yy + rnd.randrange(1, 3)), fill=0)
    return img.point(lambda v: 255 if v > 150 else 0).convert("1")


def g4(img):
    """The CCITT G4 data of a 1-bit image, in one strip (as a PDF image stream wants it)."""
    buf = io.BytesIO()
    info = TiffImagePlugin.ImageFileDirectory_v2()
    info[278] = img.height  # RowsPerStrip: one strip
    img.save(buf, "TIFF", compression="group4", tiffinfo=info)
    buf.seek(0)
    tif = Image.open(buf)
    offsets, counts = tif.tag_v2[273], tif.tag_v2[279]
    assert len(offsets) == 1, "several strips"
    return buf.getvalue()[offsets[0]: offsets[0] + counts[0]]


def build():
    objects = []

    def add(body):
        objects.append(body)
        return len(objects)

    catalog = add(None)
    pages = add(None)
    kids = []
    for n, blocks in enumerate(PAGES, start=1):
        img = page_image(n, blocks)
        data = g4(img)
        image = add(
            b"<< /Type /XObject /Subtype /Image /Width %d /Height %d /BitsPerComponent 1 /ColorSpace /DeviceGray "
            b"/Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns %d /Rows %d /BlackIs1 true >> /Length %d >>\nstream\n"
            % (W, H, W, H, len(data)) + data + b"\nendstream"
        )
        content = b"q 595.28 0 0 841.89 0 0 cm /Im0 Do Q"
        stream = add(b"<< /Length %d >>\nstream\n" % len(content) + content + b"\nendstream")
        kids.append(add(b"<< /Type /Page /Parent %d 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 %d 0 R >> >> /Contents %d 0 R >>" % (pages, image, stream)))
    objects[catalog - 1] = b"<< /Type /Catalog /Pages %d 0 R >>" % pages
    objects[pages - 1] = b"<< /Type /Pages /Kids [%s] /Count %d >>" % (b" ".join(b"%d 0 R" % k for k in kids), len(kids))
    info = add(b"<< /Title (Fissuration thermique des enrobes - scan de demonstration, fictif) /Producer (Carnet demo) >>")
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for i, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % i + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % o for o in offsets)
    out += b"trailer\n<< /Size %d /Root %d 0 R /Info %d 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, catalog, info, xref)
    OUT.write_bytes(bytes(out))
    print(f"{OUT.name} : {len(out)} octets, {len(PAGES)} pages")


build()
