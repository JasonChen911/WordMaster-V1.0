"""Create the site's share image and compact display assets from local sources."""

from base64 import b64encode
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
IMAGES = ROOT / "public" / "images"
PUBLIC = ROOT / "public"

for name in ("home", "study", "tutor", "reading"):
    source = IMAGES / f"wordmaster-{name}-real.png"
    with Image.open(source) as image:
        image.convert("RGB").save(IMAGES / f"wordmaster-{name}-real.webp", "WEBP", quality=82, method=6)

paper = IMAGES / "background-paper.webp"
with Image.open(paper) as image:
    image = image.convert("RGB")
    image.resize((1280, 853), Image.Resampling.LANCZOS).save(paper, "WEBP", quality=70, method=6)

with Image.open(IMAGES / "wordmaster-logo.webp") as logo:
    logo = logo.convert("RGBA")
    logo.resize((32, 32), Image.Resampling.LANCZOS).save(PUBLIC / "favicon-32.png", optimize=True)
    logo.resize((32, 32), Image.Resampling.LANCZOS).save(PUBLIC / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32)])
    png = PUBLIC / "favicon-32.png"
    encoded = b64encode(png.read_bytes()).decode("ascii")
    (PUBLIC / "favicon.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
        f'<image width="32" height="32" href="data:image/png;base64,{encoded}"/></svg>',
        encoding="utf-8",
    )

canvas = Image.new("RGB", (1200, 630), "#f4f8fa")
draw = ImageDraw.Draw(canvas)
draw.rounded_rectangle((56, 56, 1144, 574), radius=32, fill="#ffffff", outline="#d9e5eb", width=2)
draw.rounded_rectangle((83, 83, 1117, 547), radius=24, outline="#e8eff3", width=1)

with Image.open(IMAGES / "wordmaster-logo.webp") as logo:
    canvas.paste(logo.resize((86, 86), Image.Resampling.LANCZOS), (115, 116))

font_cn = r"C:\Windows\Fonts\msyh.ttc"
font_en = r"C:\Windows\Fonts\segoeui.ttf"
font_bold = r"C:\Windows\Fonts\msyhbd.ttc"
draw.text((220, 132), "WordMaster", font=ImageFont.truetype(font_en, 57), fill="#162936")
draw.text((115, 277), "让每一次记忆，", font=ImageFont.truetype(font_bold, 58), fill="#162936")
draw.text((115, 362), "都更有价值。", font=ImageFont.truetype(font_bold, 58), fill="#162936")
draw.text((119, 478), "AI 陪练  ·  FSRS 智能复习  ·  Windows / Ubuntu", font=ImageFont.truetype(font_cn, 26), fill="#526b78")
canvas.save(IMAGES / "og-wordmaster.png", optimize=True)

for asset in [PUBLIC / "favicon.ico", PUBLIC / "favicon-32.png", IMAGES / "background-paper.webp", IMAGES / "og-wordmaster.png"]:
    print(f"{asset.name}: {asset.stat().st_size} bytes")
