import io
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_PIXELS = 100_000_000
FORMATS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp", "BMP": "bmp", "TIFF": "tiff", "GIF": "gif"}

def target_size(w, h, o):
    if o.get("mode") == "percent":
        p = float(o.get("percent") or 0)
        if p <= 0:
            raise ValueError("Enter a percent above 0.")
        return max(1, round(w * p / 100)), max(1, round(h * p / 100))
    tw, th = int(float(o.get("width") or 0)), int(float(o.get("height") or 0))
    if tw < 0 or th < 0 or not (tw or th):
        raise ValueError("Enter a width or height above 0.")
    if o.get("lock", True):
        # Fit inside the box given; one side alone sets the scale.
        s = min(v for v in (tw / w if tw else None, th / h if th else None) if v)
        return max(1, round(w * s)), max(1, round(h * s))
    return tw or w, th or h

def resize(data, options):
    """Return (bytes, extension, width, height)."""
    try:
        im = Image.open(io.BytesIO(data))
    except (UnidentifiedImageError, Image.DecompressionBombError):
        raise ValueError("Cannot read this image, or it is too large. Try a smaller JPG or PNG.")
    fmt = im.format if im.format in FORMATS else "PNG"
    if getattr(im, "n_frames", 1) > 1:
        raise ValueError("Animated or multi-page images are not supported yet. Use a single frame.")
    if im.width * im.height > MAX_PIXELS:
        raise ValueError("Image is over 100 megapixels. Use a smaller one.")
    im = ImageOps.exif_transpose(im)
    size = target_size(im.width, im.height, options)
    if size[0] * size[1] > MAX_PIXELS:
        raise ValueError("Result would be over 100 megapixels. Enter a smaller size.")
    icc, exif = im.info.get("icc_profile"), im.getexif()
    if im.mode in ("P", "1"):
        im = im.convert("RGBA" if "transparency" in im.info else "RGB")
    out_im = im.resize(size, Image.Resampling.LANCZOS)
    out_im.info = {k: v for k, v in out_im.info.items() if k == "transparency"}
    kw = {"quality": 92} if fmt in ("JPEG", "WEBP") else {}
    if icc:
        kw["icc_profile"] = icc
    if options.get("keep_metadata") and exif and fmt in ("JPEG", "PNG", "WEBP"):
        kw["exif"] = exif.tobytes()
    out = io.BytesIO()
    out_im.save(out, fmt, **kw)
    return out.getvalue(), FORMATS[fmt], *size
