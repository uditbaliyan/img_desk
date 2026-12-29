from PIL import Image, ImageOps
from .common import EXT, load, encode
from .compress import fit_size

PER_INCH = {"inch": 1, "cm": 2.54, "mm": 25.4}
PRESETS = {
    "Instagram post 1080x1080 px": (1080, 1080, "pixels"), "Instagram story 1080x1920 px": (1080, 1920, "pixels"),
    "YouTube thumbnail 1280x720 px": (1280, 720, "pixels"), "600x600 px": (600, 600, "pixels"),
    "2x2 inch": (2, 2, "inch"), "3x4 inch": (3, 4, "inch"), "4x6 inch": (4, 6, "inch"),
    "35x45 mm": (35, 45, "mm"), "6x2 cm": (6, 2, "cm"), "50x20 mm": (50, 20, "mm"),
}

def target_size(w, h, o):
    mode = o.get("mode", "pixels")
    if mode == "percent":
        p = float(o.get("percent") or 0)
        if p <= 0:
            raise ValueError("Enter a percent above 0.")
        return max(1, round(w * p / 100)), max(1, round(h * p / 100))
    k = float(o.get("dpi") or 300) / PER_INCH[mode] if mode in PER_INCH else 1
    tw, th = (round(float(o.get(n) or 0) * k) for n in ("width", "height"))
    if tw < 0 or th < 0 or not (tw or th):
        raise ValueError("Enter a width or height above 0.")
    if o.get("lock", True):
        s = min(v for v in (tw / w if tw else None, th / h if th else None) if v)
        return max(1, round(w * s)), max(1, round(h * s))
    return tw or w, th or h

def resize(data, o):
    im, fmt = load(data)
    o = dict(o)
    if o.get("preset") in PRESETS:
        o["width"], o["height"], o["mode"] = PRESETS[o["preset"]]
        o.setdefault("fit", "crop")
        if o["fit"] == "inside":
            o["fit"] = "crop"  # a preset promises exact dimensions
    fit = o.get("fit", "inside")
    if fit != "inside":
        o["lock"] = False
    size = target_size(im.width, im.height, o)
    if size[0] * size[1] > 100_000_000:
        raise ValueError("Result would be over 100 megapixels. Enter a smaller size.")
    if im.mode in ("P", "1"):
        im = im.convert("RGBA")
    info = dict(im.info)
    if fit == "crop":
        out = ImageOps.fit(im, size, Image.Resampling.LANCZOS)
    elif fit == "pad":
        fill = (0, 0, 0, 0) if "A" in im.mode else "white"
        out = ImageOps.pad(im, size, Image.Resampling.LANCZOS, color=fill)
    else:
        out = im.resize(size, Image.Resampling.LANCZOS)
    out.info = info
    keep = bool(o.get("keep_metadata"))
    dpi = float(o.get("dpi") or 300) if o.get("mode") in PER_INCH else None
    limit = float(o.get("max_kb") or 0)
    if limit:
        body = fit_size(out, fmt, int(limit * 1024), False, keep, dpi)[0]
    else:
        body = encode(out, fmt, 92, keep, dpi)
    return body, EXT[fmt], *size
