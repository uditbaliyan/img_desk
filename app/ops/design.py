import io
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps
from .common import EXT, load, encode
from .compress import fit_size, pad
from .resize import PRESETS

def _done(im, fmt, o, dpi=None):
    return encode(im, fmt, 92, bool(o.get("keep_metadata")), dpi), EXT[fmt], *im.size

def _with(src, new):
    new.info = dict(src.info)
    new.info.pop("transparency", None)
    return new

def border(data, o):
    im, fmt = load(data)
    n = int(float(o.get("size") or 0))
    if not 1 <= n <= 2000:
        raise ValueError("Enter a border from 1 to 2000 px.")
    return _done(_with(im, ImageOps.expand(im.convert("RGBA"), n, o.get("color", "white"))), fmt, o)

def text(data, o):
    im, fmt = load(data)
    words = str(o.get("text") or "").strip()
    if not words:
        raise ValueError("Enter some text.")
    if not words.isascii():
        raise ValueError("Only English letters, digits and symbols are supported for now.")
    base = im.convert("RGBA")
    layer = Image.new("RGBA", base.size)
    draw = ImageDraw.Draw(layer)
    font = ImageFont.load_default(size=max(6, int(float(o.get("size") or 32))))
    alpha = round(255 * min(100, max(1, float(o.get("opacity") or 100))) / 100)
    rgb = {"black": (0, 0, 0), "white": (255, 255, 255), "red": (200, 0, 0), "blue": (0, 0, 200)}[o.get("color", "white")]
    l, t, r, b = draw.textbbox((0, 0), words, font=font)
    w, h, m = r - l, b - t, 10
    place = o.get("position", "bottom-right")
    if place == "tile":
        points = [(x, y) for y in range(m, base.height, h * 4) for x in range(m, base.width, w + h * 2)]
    else:
        x = {"left": m, "right": base.width - w - m}.get(place.split("-")[-1], (base.width - w) // 2)
        y = {"top": m, "bottom": base.height - h - m}.get(place.split("-")[0], (base.height - h) // 2)
        points = [(x, y)]
    for x, y in points:
        draw.text((x - l, y - t), words, font=font, fill=(*rgb, alpha))
    return _done(_with(im, Image.alpha_composite(base, layer)), fmt, o)

def watermark(files, o):
    if not isinstance(files, list) or len(files) != 2:
        raise ValueError("Choose a watermark image in the options.")
    (im, fmt), (logo, _) = load(files[0]), load(files[1])
    base, logo = im.convert("RGBA"), logo.convert("RGBA")
    w = max(1, round(base.width * min(100, max(1, float(o.get("scale") or 20))) / 100))
    logo = logo.resize((w, max(1, round(logo.height * w / logo.width))), Image.Resampling.LANCZOS)
    alpha = min(100, max(1, float(o.get("opacity") or 50))) / 100
    logo.putalpha(logo.getchannel("A").point(lambda v: round(v * alpha)))
    place, m = o.get("position", "bottom-right"), 10
    if place == "tile":
        points = [(x, y) for y in range(m, base.height, logo.height * 2) for x in range(m, base.width, w * 2)]
    else:
        x = {"left": m, "right": base.width - w - m}.get(place.split("-")[-1], (base.width - w) // 2)
        y = {"top": m, "bottom": base.height - logo.height - m}.get(place.split("-")[0], (base.height - logo.height) // 2)
        points = [(x, y)]
    layer = Image.new("RGBA", base.size)
    for point in points:
        layer.paste(logo, point)
    return _done(_with(im, Image.alpha_composite(base, layer)), fmt, o)

def name_date(data, o):
    """White strip under the photo with name and date."""
    im, fmt = load(data)
    lines = [s for s in (str(o.get(k) or "").strip() for k in ("name", "date")) if s]
    if not lines or not all(s.isascii() for s in lines):
        raise ValueError("Enter a name or date in English letters and digits.")
    size = max(10, im.width // 14)
    while size > 6 and max(ImageFont.load_default(size=size).getlength(s) for s in lines) > im.width - 8:
        size -= 1
    font, row = ImageFont.load_default(size=size), round(size * 1.3)
    out = Image.new("RGB", (im.width, im.height + row * len(lines) + 6), "white")
    rgba = im.convert("RGBA")
    out.paste(rgba, (0, 0), rgba)
    draw = ImageDraw.Draw(out)
    for i, s in enumerate(lines):
        draw.text((im.width / 2, im.height + 3 + row * i), s, font=font, fill="black", anchor="ma")
    return _done(_with(im, out), fmt, o)

def adjust(data, o):
    im, fmt = load(data)
    rgba = im.convert("RGBA")
    alpha, out = rgba.getchannel("A"), rgba.convert("RGB")
    for name, tool in (("brightness", ImageEnhance.Brightness), ("contrast", ImageEnhance.Contrast),
                       ("saturation", ImageEnhance.Color), ("sharpness", ImageEnhance.Sharpness)):
        v = o.get(name)
        out = tool(out).enhance(float(100 if v in (None, "") else v) / 100)
    f = o.get("filter", "none")
    if f == "grayscale":
        out = ImageOps.grayscale(out).convert("RGB")
    elif f == "sepia":
        out = ImageOps.colorize(ImageOps.grayscale(out), "#2b1700", "#fff0d0")
    elif f == "invert":
        out = ImageOps.invert(out)
    out.putalpha(alpha)
    return _done(_with(im, out), fmt, o)

def blur_area(data, o):
    im, fmt = load(data)
    x, y, w, h = (int(float(o.get(n) or 0)) for n in ("x", "y", "width", "height"))
    if w <= 0 or h <= 0 or x < 0 or y < 0 or x + w > im.width or y + h > im.height:
        raise ValueError(f"The area must fit inside {im.width} x {im.height} px.")
    out = _with(im, im.convert("RGBA"))
    part = out.crop((x, y, x + w, y + h))
    if o.get("style") == "pixelate":
        part = part.resize((max(1, w // 16), max(1, h // 16))).resize((w, h), Image.Resampling.NEAREST)
    else:
        part = part.filter(ImageFilter.GaussianBlur(max(8, min(w, h) // 8)))
    out.paste(part, (x, y))
    return _done(out, fmt, o)

def signature(data, o):
    """Dark ink on white or transparent, trimmed, optionally within a KB range."""
    im, _ = load(data)
    rgba = im.convert("RGBA")
    flat = Image.new("RGBA", im.size, "white")
    flat.alpha_composite(rgba)
    limit = int(float(o.get("threshold") or 150))
    ink = flat.convert("L").point(lambda v: 255 if v < limit else 0)
    box = ink.getbbox()
    if not box:
        raise ValueError("No ink found. Raise the threshold.")
    ink, flat = ink.crop(box), flat.crop(box)
    clear = o.get("background") == "transparent"
    out = Image.new("RGBA", ink.size, (255, 255, 255, 0 if clear else 255))
    out.paste(flat, mask=ink)
    fmt = "PNG" if clear else "JPEG"
    if o.get("width") and o.get("height"):
        size = int(float(o["width"])), int(float(o["height"]))
        out = ImageOps.pad(out, size, Image.Resampling.LANCZOS, color=(255, 255, 255, 0 if clear else 255))
    low, high = (float(o.get(k) or 0) for k in ("min_kb", "max_kb"))
    if high and low > high:
        raise ValueError("The minimum KB is above the maximum.")
    if high:
        body, w, h = fit_size(out, fmt, int(high * 1024))
    else:
        body, (w, h) = encode(out, fmt), out.size
    body = pad(body, fmt, int(low * 1024))
    if high and len(body) > high * 1024:
        raise ValueError("The KB range is too narrow. Widen it.")
    return body, EXT[fmt], w, h

def sheet(data, o):
    """Repeat one photo on a 300 DPI sheet with cut lines."""
    im, _ = load(data)
    px = lambda inches: round(inches * 300)
    page = (px(8.27), px(11.69)) if o.get("paper") == "A4" else (px(4), px(6))
    w, h, unit = PRESETS[o.get("photo", "35x45 mm")]
    k = {"inch": 300, "mm": 300 / 25.4}[unit]
    photo = ImageOps.fit(im.convert("RGB"), (round(w * k), round(h * k)), Image.Resampling.LANCZOS)
    gap = 0 if o.get("paper") != "A4" else 30
    cols, rows = ((page[i] - gap) // (photo.size[i] + gap) for i in (0, 1))
    left = (page[0] - cols * photo.width - (cols - 1) * gap) // 2
    top = (page[1] - rows * photo.height - (rows - 1) * gap) // 2
    out = Image.new("RGB", page, "white")
    draw = ImageDraw.Draw(out)
    count = int(float(o.get("copies") or 0)) or cols * rows
    for r in range(rows):
        for c in range(cols):
            if r * cols + c >= count:
                break
            x, y = left + c * (photo.width + gap), top + r * (photo.height + gap)
            out.paste(photo, (x, y))
            if o.get("guides", True):
                draw.rectangle((x, y, x + photo.width - 1, y + photo.height - 1), outline="gray")
    return encode(out, "JPEG", 95, dpi=300), "jpg", *page
