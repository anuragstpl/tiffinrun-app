# Tiffin Run's icon: a stacked steel tiffin with a teal lid on chili red, a dabbawala's white
# cap peeking over the top.
import cairosvg

BG = "#C23B27"

def art(scale=1.0, mono=False):
    s = scale
    X = lambda v: 512 + (v - 512) * s
    W = lambda v: v * s
    steel = ["#E9EDF0", "#D3D9DE", "#E9EDF0"]
    if mono:
        steel = ["#ffffff"] * 3
    ink = "#ffffff" if mono else "#1D2440"
    parts = []
    # handle
    parts.append(f'<path d="M{X(392)} {X(330)} C{X(392)} {X(170)} {X(632)} {X(170)} {X(632)} {X(330)}" fill="none" stroke="{ink if mono else "#5E6478"}" stroke-width="{W(44)}" stroke-linecap="round"/>')
    # lid
    parts.append(f'<rect x="{X(330)}" y="{X(300)}" width="{W(364)}" height="{W(70)}" rx="{W(24)}" fill="{"#ffffff" if mono else "#1F7A72"}"/>')
    for i in range(3):
        y = 368 + i * 128
        parts.append(f'<rect x="{X(300)}" y="{X(y)}" width="{W(424)}" height="{W(120)}" rx="{W(40)}" fill="{steel[i]}" stroke="{ink}" stroke-width="{W(10)}"/>')
    if not mono:
        parts.append(f'<rect x="{X(332)}" y="{X(392)}" width="{W(40)}" height="{W(74)}" rx="{W(20)}" fill="#ffffff" opacity="0.8"/>')
        parts.append(f'<text x="{X(536)}" y="{X(452)}" text-anchor="middle" font-family="Baloo 2, Arial Black, sans-serif" font-weight="800" font-size="{W(96)}" fill="#1D2440">C·4</text>')
    return f'<g transform="translate(0 {W(60)})">' + "".join(parts) + "</g>"

def svg(body, bg=None):
    b = f'<rect width="1024" height="1024" fill="{bg}"/>' if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">{b}{body}</svg>'

files = {
    "icon.svg": svg(art(1.12), BG),
    "icon-fg.svg": svg(art(0.78)),
    "icon-bg.svg": svg("", BG),
    "icon-mono.svg": svg(art(0.78, mono=True)),
}
for name, content in files.items():
    open(name, "w").write(content)
    cairosvg.svg2png(bytestring=content.encode(), write_to=name.replace(".svg", ".png"), output_width=1024, output_height=1024)
cairosvg.svg2png(bytestring=files["icon.svg"].encode(), write_to="play-icon-512.png", output_width=512, output_height=512)
print("ok")
