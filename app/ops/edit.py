import struct, zlib
from PIL import Image, ImageFilter, ImageOps
from .common import EXT, load, encode

def _done(im, fmt, o):
    return encode(im, fmt, 92, bool(o.get("keep_metadata"))), EXT[fmt], *im.size

def crop(data, o):
    im, fmt = load(data)
    x, y, w, h = (int(float(o.get(n) or 0)) for n in ("x", "y", "width", "height"))
    ratio = o.get("ratio", "free")
    if ratio != "free":
        a, b = map(int, ratio.split(":"))
        w = min(im.width, im.height * a // b)
        h = w * b // a
        x, y = (im.width - w) // 2, (im.height - h) // 2
    if w <= 0 or h <= 0 or x < 0 or y < 0 or x + w > im.width or y + h > im.height:
        raise ValueError(f"The crop box must fit inside {im.width} x {im.height} px.")
    return _done(im.crop((x, y, x + w, y + h)), fmt, o)

def rotate(data, o):
    im, fmt = load(data)
    only = o.get("only", "all")
    if not ((only == "landscape" and im.width <= im.height) or (only == "portrait" and im.height <= im.width)):
        angle = float(o.get("angle", 90)) % 360
        if o.get("flip_h"):
            im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if o.get("flip_v"):
            im = im.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        if angle % 90:
            im = im.convert("RGBA").rotate(-angle, expand=True, resample=Image.Resampling.BICUBIC)
        elif angle:
            im = im.transpose(Image.Transpose[{90: "ROTATE_270", 180: "ROTATE_180", 270: "ROTATE_90"}[angle]])
    return _done(im, fmt, o)

def flip(data, o):
    im, fmt = load(data)
    side = "FLIP_TOP_BOTTOM" if o.get("direction") == "vertical" else "FLIP_LEFT_RIGHT"
    return _done(im.transpose(Image.Transpose[side]), fmt, o)

def convert(data, o):
    im, fmt = load(data)
    if fmt != "JPEG":
        raise ValueError("Pick a JPG file.")
    fmt = o.get("to", "png").upper()
    return _done(im, fmt, o)

def set_dpi(data, o):
    """Change the DPI tag only; image data is copied byte for byte."""
    im, fmt = load(data)
    dpi = int(float(o.get("dpi") or 0))
    if not 1 <= dpi <= 65535:
        raise ValueError("Enter a DPI from 1 to 65535.")
    if fmt == "JPEG":
        app0 = b"\xff\xe0\x00\x10JFIF\x00\x01\x01\x01" + struct.pack(">HH", dpi, dpi) + b"\x00\x00"
        start = 2
        if data[2:4] == b"\xff\xe0":
            start = 4 + int.from_bytes(data[4:6], "big")
        out = data[:2] + app0 + data[start:]
    elif fmt == "PNG":
        ppm = round(dpi / 0.0254)
        body = b"pHYs" + struct.pack(">IIB", ppm, ppm, 1)
        chunk = struct.pack(">I", 9) + body + struct.pack(">I", zlib.crc32(body))
        out, i = data[:8], 8
        while i < len(data):
            end = i + 12 + int.from_bytes(data[i:i + 4], "big")
            if data[i + 4:i + 8] != b"pHYs":
                out += data[i:end]
            if data[i + 4:i + 8] == b"IHDR":
                out += chunk
            i = end
    else:
        raise ValueError("DPI can be changed for JPG and PNG only.")
    return out, EXT[fmt], *Image.open(__import__("io").BytesIO(out)).size

def enhance(data, o):
    """Classical filters, no AI model."""
    im, fmt = load(data)
    alpha = im.convert("RGBA").getchannel("A") if im.has_transparency_data else None
    out = im.convert("RGB")
    level = min(3, max(0, int(float(o.get("denoise") or 0))))
    if level:
        out = Image.blend(out, out.filter(ImageFilter.MedianFilter(3)), level / 3)
    if o.get("levels"):
        out = ImageOps.autocontrast(out, cutoff=0.5, preserve_tone=True)
    amount = min(300, max(0, int(float(o.get("sharpen") or 0))))
    if amount:
        out = out.filter(ImageFilter.UnsharpMask(radius=2, percent=amount, threshold=3))
    if alpha:
        out.putalpha(alpha)
    out.info["icc_profile"], out.info["exif"] = im.info.get("icc_profile"), im.info.get("exif", b"")
    return _done(out, fmt, o)
