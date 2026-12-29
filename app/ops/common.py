import io
from PIL import Image, ImageOps, UnidentifiedImageError

EXT = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp", "BMP": "bmp", "TIFF": "tiff", "GIF": "gif"}

def load(data, animated=False):
    """Return (upright image, format)."""
    try:
        im = Image.open(io.BytesIO(data))
    except (UnidentifiedImageError, Image.DecompressionBombError):
        raise ValueError("Cannot read this image, or it is too large. Try a smaller JPG or PNG.")
    fmt = im.format if im.format in EXT else "PNG"
    if im.width * im.height > 100_000_000:
        raise ValueError("Image is over 100 megapixels. Use a smaller one.")
    if getattr(im, "n_frames", 1) > 1:
        if not animated:
            raise ValueError("Animated or multi-page images are not supported by this tool.")
        return im, fmt
    return ImageOps.exif_transpose(im), fmt

def encode(im, fmt, quality=92, keep=False, dpi=None):
    icc, exif, alpha = im.info.get("icc_profile"), im.getexif(), im.info.get("transparency")
    if im.mode in ("P", "1"):
        im = im.convert("RGBA" if alpha is not None else "RGB")
        alpha = None
    if fmt in ("JPEG", "BMP") and ("A" in im.mode or alpha is not None):
        rgba = im.convert("RGBA")
        im = Image.new("RGB", im.size, "white")
        im.paste(rgba, mask=rgba)
    im = im.copy()
    im.info = {} if alpha is None else {"transparency": alpha}
    if fmt == "PNG" and quality < 90:
        rgba = im.mode != "RGB"
        im = im.convert("RGBA" if rgba else "RGB").quantize(
            max(2, quality * 256 // 100), Image.Quantize.FASTOCTREE if rgba else Image.Quantize.MEDIANCUT)
    kw = {"quality": quality} if fmt in ("JPEG", "WEBP") else {}
    if fmt == "PNG":
        kw["optimize"] = True
    if icc and fmt != "GIF":
        kw["icc_profile"] = icc
    if keep and exif and fmt in ("JPEG", "PNG", "WEBP"):
        kw["exif"] = exif.tobytes()
    if dpi:
        kw["dpi"] = (dpi, dpi)
    out = io.BytesIO()
    im.save(out, fmt, **kw)
    return out.getvalue()
