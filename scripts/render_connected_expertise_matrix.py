from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


WIDTH = 3840
HEIGHT = 1296
BACKGROUND = (0, 25, 53)
TEXT = (226, 237, 250)
LINE = (64, 91, 124)
BLUE = (32, 130, 232)
ORANGE = (255, 147, 0)

output = Path(__file__).resolve().parents[1] / "public/images/pages/domains/connected-expertise-matrix-4k.png"
output.parent.mkdir(parents=True, exist_ok=True)

image = Image.new("RGB", (WIDTH, HEIGHT), BACKGROUND)
draw = ImageDraw.Draw(image)

font_path = "/System/Library/Fonts/SFNS.ttf"
label_font = ImageFont.truetype(font_path, 66)
header_font = ImageFont.truetype(font_path, 60)

rows = [
    "Neurodata",
    "AI + Biosensing",
    "Multiomics + Health",
    "Neuro Rights",
    "Digital Psychology",
    "Robotics + Embodiment",
]
columns = [
    ("Human", "data"),
    ("Biology",),
    ("AI +", "inference"),
    ("Behaviour",),
    ("Rights +", "governance"),
    ("Embodied", "intelligence"),
]
primary = {(0, 0), (0, 4), (1, 2), (2, 1), (3, 4), (4, 3), (5, 2), (5, 5)}

left = 84
label_width = 920
grid_left = left + label_width
grid_right = WIDTH - 120
column_width = (grid_right - grid_left) / len(columns)
header_y = 72
row_top = 286
row_height = 144

for column_index, lines in enumerate(columns):
    center_x = grid_left + column_width * (column_index + 0.5)
    line_height = 70
    block_height = line_height * len(lines)
    for line_index, line in enumerate(lines):
        box = draw.textbbox((0, 0), line, font=header_font)
        text_width = box[2] - box[0]
        draw.text(
            (center_x - text_width / 2, header_y + line_index * line_height + (140 - block_height) / 2),
            line,
            font=header_font,
            fill=TEXT,
        )

for row_index, label in enumerate(rows):
    center_y = row_top + row_height * row_index
    label_box = draw.textbbox((0, 0), label, font=label_font)
    label_height = label_box[3] - label_box[1]
    draw.text((left, center_y - label_height / 2 - 6), label, font=label_font, fill=TEXT)

    if row_index < len(rows) - 1:
        separator_y = center_y + row_height / 2
        draw.line((left, separator_y, grid_right, separator_y), fill=LINE, width=4)

    for column_index in range(len(columns)):
        center_x = grid_left + column_width * (column_index + 0.5)
        radius = 30
        bounds = (
            center_x - radius,
            center_y - radius,
            center_x + radius,
            center_y + radius,
        )
        if (row_index, column_index) in primary:
            glow_radius = 55
            glow = Image.new("RGBA", image.size, (0, 0, 0, 0))
            glow_draw = ImageDraw.Draw(glow)
            for step in range(7, 0, -1):
                alpha = 8 + (7 - step) * 3
                extent = glow_radius + step * 5
                glow_draw.ellipse(
                    (center_x - extent, center_y - extent, center_x + extent, center_y + extent),
                    fill=(*ORANGE, alpha),
                )
            image = Image.alpha_composite(image.convert("RGBA"), glow).convert("RGB")
            draw = ImageDraw.Draw(image)
            draw.ellipse(bounds, fill=ORANGE)
        else:
            draw.ellipse(bounds, outline=BLUE, width=7)

image.save(output, format="PNG", optimize=True)
print(output)
