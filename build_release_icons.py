from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parent
SIZES = [(size, size) for size in (16, 24, 32, 48, 64, 128, 256)]
RESAMPLE = Image.Resampling.LANCZOS


def build_icons():
    public = ROOT / 'web' / 'public'
    installer = ROOT / 'installer' / 'installer_assets'
    with Image.open(public / 'logo.png') as source:
        logo = source.convert('RGBA').resize((512, 512), RESAMPLE)
    mask = Image.new('L', logo.size)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 511, 511), radius=115, fill=255)
    logo.putalpha(mask)

    setup = Image.new('RGBA', logo.size)
    setup.alpha_composite(logo.resize((432, 432), RESAMPLE), (24, 0))
    draw = ImageDraw.Draw(setup)
    draw.rounded_rectangle((289, 300, 511, 511), radius=52, fill='#EDF4FD')
    draw.rounded_rectangle((302, 313, 498, 498), radius=40, fill='#215A9B')
    draw.rounded_rectangle((333, 433, 468, 470), radius=8, fill='#FFFFFF')
    draw.polygon(((386, 344), (414, 344), (414, 389), (442, 389),
                  (400, 428), (358, 389), (386, 389)), fill='#FFFFFF')

    for name in ('logo.png', 'wordmaster-logo.png'):
        logo.save(public / name, optimize=True)
    logo.save(ROOT / 'resources' / 'icon.ico', sizes=SIZES)
    setup.save(installer / 'icon.ico', sizes=SIZES)
    setup.resize((32, 32), RESAMPLE).save(installer / 'window_icon.png')
    setup.resize((112, 112), RESAMPLE).save(installer / 'welcome_logo.png')


if __name__ == '__main__':
    build_icons()
