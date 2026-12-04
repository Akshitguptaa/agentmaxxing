"""Draw public/og.png, the 1200x630 preview X shows for agentmaxxing.in links.

Run: python scripts/make-og.py   (needs Pillow; uses Windows fonts, falls back to the default font)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
LIME, INK, PAPER, GREY = '#C8F135', '#0E0E10', '#F2F2EE', '#3A3A36'
FONTS = Path('C:/Windows/Fonts')


def font(name, size):
    try:
        return ImageFont.truetype(str(FONTS / name), size)
    except OSError:
        return ImageFont.load_default(size)


img = Image.new('RGB', (W, H), LIME)
d = ImageDraw.Draw(img)

# logo
d.rounded_rectangle((64, 56, 112, 104), radius=10, fill=INK)
d.line([(78, 88), (86, 72), (94, 84), (102, 76)], fill=LIME, width=5, joint='curve')
d.text((128, 58), 'agentmaxxing', font=font('segoeuib.ttf', 36), fill=INK)

d.text((60, 150), 'Your 2026,', font=font('segoeuib.ttf', 120), fill=INK)
d.text((60, 280), 'agentmaxxed.', font=font('segoeuib.ttf', 120), fill=INK)
d.text((64, 440), 'Cards from your Claude Code, Codex, Gemini, Copilot and Cursor logs.', font=font('segoeui.ttf', 30), fill=INK)
d.text((64, 480), 'Your prompts and code never leave your machine.', font=font('segoeui.ttf', 30), fill=INK)

d.rounded_rectangle((64, 540, 470, 600), radius=14, fill=INK)
d.text((88, 551), 'npx agentmaxxing', font=font('consolab.ttf', 30), fill=LIME)
d.text((W - 64, 572), 'agentmaxxing.in', font=font('consolab.ttf', 28), fill=INK, anchor='rm')

out = Path(__file__).resolve().parent.parent / 'public' / 'og.png'
img.save(out, optimize=True)
print('wrote', out)
