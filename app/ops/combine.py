"""Passport, signature resize, and many-images-to-one tools."""
import io
from PIL import Image, ImageOps, ImageDraw
from .common import EXT, load, encode
from .compress import fit_size, pad
from .resize import PRESETS, target_size

def _num(o, k, d=0):
    v = o.get(k)
    return float(d if v in (None, "") else v)

def _px(w, h, unit, dpi=300):
    k = {"pixels": 1, "inch": dpi, "cm": dpi / 2.54, "mm": dpi / 25.4}[unit]
    return round(w * k), round(h * k)

def _rgb(data):
    rgba = load(data)[0].convert("RGBA")
    out = Image.new("RGB", rgba.size, "white")
    out.paste(rgba, mask=rgba)
    return out

def _canvas(w, h, color="white"):
    if w * h > 100_000_000:
        raise ValueError("Result would be over 100 megapixels. Use fewer or smaller images.")
    return Image.new("RGB", (w, h), color)

def _jpg(im, dpi=None):
    return encode(im, "JPEG", 92, dpi=dpi), "jpg", *im.size

def passport(data, o):
    """zoom 100 = fill the frame; dx/dy move the photo, in % of the frame."""
    if o.get("size") == "custom":
        size = _px(*(min(200, max(10, _num(o, k, d))) for k, d in (("width", 35), ("height", 45))), "mm")
    else:
        size = _px(*PRESETS[o.get("size", "35x45 mm")])
    im = _rgb(data).rotate(-_num(o, "angle"), Image.Resampling.BICUBIC, expand=True, fillcolor="white")
    s = max(size[0] / im.width, size[1] / im.height) * min(500, max(20, _num(o, "zoom", 100))) / 100
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.Resampling.LANCZOS)
    out = _canvas(*size)
    out.paste(im, tuple(round((size[i] - im.size[i]) / 2 + size[i] * _num(o, k) / 100) for i, k in enumerate(("dx", "dy"))))
    return _jpg(out, 300)

def signature_size(data, o):
    im, fmt = load(data)
    unit, dpi = o.get("mode", "pixels"), _num(o, "dpi", 200)
    w, h = _px(_num(o, "width"), _num(o, "height"), unit, dpi)
    if w <= 0 or h <= 0 or w * h > 25_000_000:
        raise ValueError("Enter a valid width and height.")
    low, high = _num(o, "min_kb"), _num(o, "max_kb")
    if high and low > high:
        raise ValueError("The minimum KB is above the maximum.")
    out = ImageOps.pad(_rgb(data), (w, h), Image.Resampling.LANCZOS, color="white")
    fmt = fmt if fmt == "PNG" else "JPEG"
    meta = None if unit == "pixels" else dpi
    body = fit_size(out, fmt, int(high * 1024), False, dpi=meta)[0] if high else encode(out, fmt, dpi=meta)
    body = pad(body, fmt, int(low * 1024))
    if high and len(body) > high * 1024:
        raise ValueError("The KB range is too narrow. Widen it.")
    return body, EXT[fmt], w, h

def to_jpg(data, o):
    return _jpg(_rgb(data))

def _stack(images, vertical, gap, color):
    a = 1 if vertical else 0  # axis the images run along
    size = [0, 0]
    size[a] = sum(i.size[a] for i in images) + gap * (len(images) - 1)
    size[1 - a] = max(i.size[1 - a] for i in images)
    out, at = _canvas(*size, color), 0
    for im in images:
        pos = [(size[0] - im.width) // 2, (size[1] - im.height) // 2]
        pos[a] = at
        out.paste(im, tuple(pos))
        at += im.size[a] + gap
    return out

def join(files, o):
    """Scale all to the smallest shared side, then place in a row or column."""
    images, vertical = [_rgb(f) for f in files], o.get("direction") == "stacked"
    side = 0 if vertical else 1
    n = min(i.size[side] for i in images)
    images = [i if i.size[side] == n else ImageOps.contain(
        i, (n, 10**6) if vertical else (10**6, n), Image.Resampling.LANCZOS) for i in images]
    return _jpg(_stack(images, vertical, max(0, int(_num(o, "gap"))), o.get("color", "white")))

def photo_signature(files, o):
    if len(files) != 2:
        raise ValueError("Pick exactly two files: the photo first, then the signature.")
    photo, sign = map(_rgb, files)
    sign = ImageOps.contain(sign, (photo.width, max(1, photo.height // 3)), Image.Resampling.LANCZOS)
    return _jpg(_stack([photo, sign], True, max(0, int(_num(o, "gap", 8))), "white"))

def _layout(files, o):
    """Fixed layouts on a canvas of a chosen size. Cells without a photo stay blank."""
    width, height = (min(4000, max(200, int(_num(o, k, 2000)))) for k in ("width", "height"))
    gap, edge, radius = (min(200, max(0, int(_num(o, k)))) for k in ("gap", "border", "radius"))
    cells = {"2 columns": [(0, 0, 1, 2), (1, 0, 1, 2)], "2 rows": [(0, 0, 2, 1), (0, 1, 2, 1)],
             "1 large and 2 small": [(0, 0, 1, 2), (1, 0, 1, 1), (1, 1, 1, 1)]}.get(
                 o["layout"], [(0, 0, 1, 1), (1, 0, 1, 1), (0, 1, 1, 1), (1, 1, 1, 1)])
    w, h = (width - 2 * edge - gap) // 2, (height - 2 * edge - gap) // 2
    out = _canvas(width, height, o.get("color", "white"))
    for f, (c, r, cw, rh) in zip(files, cells):
        size = (cw * w + (cw - 1) * gap, rh * h + (rh - 1) * gap)
        photo = ImageOps.fit(_rgb(f), size, Image.Resampling.LANCZOS)
        mask = Image.new("L", size, 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius, fill=255)
        out.paste(photo, (edge + c * (w + gap), edge + r * (h + gap)), mask)
    return _jpg(out)

def collage(files, o):
    if o.get("layout"):
        return _layout(files, o)
    cols = min(len(files), max(1, int(_num(o, "columns", 2))))
    cell = min(2000, max(50, int(_num(o, "cell", 600))))
    gap, rows = max(0, int(_num(o, "gap", 10))), -(-len(files) // cols)
    out = _canvas(cols * cell + (cols + 1) * gap, rows * cell + (rows + 1) * gap, o.get("color", "white"))
    for n, f in enumerate(files):
        r, c = divmod(n, cols)
        out.paste(ImageOps.fit(_rgb(f), (cell, cell), Image.Resampling.LANCZOS),
                  (gap + c * (cell + gap), gap + r * (cell + gap)))
    return _jpg(out)

def gif(files, o):
    first = _rgb(files[0])
    w, h = target_size(*first.size, {"width": o.get("width") or first.width})
    if w * h * len(files) > 100_000_000:
        raise ValueError("Too many pixels for one GIF. Lower the width or use fewer images.")
    frames = [ImageOps.pad(_rgb(f), (w, h), color="white") for f in files]
    loop = int(_num(o, "loop"))  # total plays, 0 = forever
    kw = {} if loop == 1 else {"loop": max(0, loop - 1)}
    out = io.BytesIO()
    frames[0].save(out, "GIF", save_all=True, append_images=frames[1:],
                   duration=max(20, int(_num(o, "delay", 500))), **kw)
    return out.getvalue(), "gif", w, h

def pdf(files, o):
    paper = o.get("page", "A4")
    margin = _px(max(0, _num(o, "margin", 10)), 0, "mm", 150)[0]
    pages = []
    for f in files:
        im = _rgb(f)
        if paper == "fit":
            pages.append(ImageOps.expand(im, margin, "white"))
            continue
        w, h = _px(*{"A4": (210, 297, "mm"), "Letter": (8.5, 11, "inch")}[paper], 150)
        if im.width > im.height:
            w, h = h, w
        box = (w - 2 * margin, h - 2 * margin)
        if min(box) <= 0:
            raise ValueError("The margin is too large for this page.")
        im = ImageOps.contain(im, box, Image.Resampling.LANCZOS)
        page = _canvas(w, h)
        page.paste(im, ((w - im.width) // 2, (h - im.height) // 2))
        pages.append(page)
    out = io.BytesIO()
    pages[0].save(out, "PDF", save_all=True, append_images=pages[1:], resolution=150)
    return out.getvalue(), "pdf", 0, 0
