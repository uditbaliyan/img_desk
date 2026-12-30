import io, re, struct, zlib
from PIL import Image, ImageSequence
from .common import EXT, load, encode

def pad(data, fmt, size):
    """Grow a file to at least `size` bytes with ignored data. Pixels are untouched."""
    need = size - len(data)
    if need <= 0:
        return data
    if fmt == "JPEG":
        blocks = b""
        while need > 0:
            n = min(max(need - 4, 0), 65533)
            blocks += b"\xff\xfe" + struct.pack(">H", n + 2) + bytes(n)
            need -= n + 4
        return data[:2] + blocks + data[2:]
    if fmt == "PNG":
        body = b"paDd" + bytes(max(need - 12, 0))
        chunk = struct.pack(">I", len(body) - 4) + body + struct.pack(">I", zlib.crc32(body))
        return data[:-12] + chunk + data[-12:]
    if fmt == "WEBP":
        n = max(need - 8, 0)
        n += n % 2
        out = data + b"JUNK" + struct.pack("<I", n) + bytes(n)
        return out[:4] + struct.pack("<I", len(out) - 8) + out[8:]
    raise ValueError("Increasing size works for JPG, PNG and WebP only.")

def fit_size(im, fmt, limit, scale=True, keep=False, dpi=None):
    """Best encoding not above `limit` bytes. Returns (bytes, width, height)."""
    while True:
        lo, hi, best = 5, 95, None
        while lo <= hi:
            q = (lo + hi) // 2
            out = encode(im, fmt, q, keep, dpi)
            if len(out) <= limit:
                best, lo = out, q + 1
            else:
                hi = q - 1
        if best:
            return best, *im.size
        if not scale or max(im.size) <= 1:
            raise ValueError("Cannot reach that size. Allow scaling down or raise the limit.")
        im = im.resize((max(1, im.width * 85 // 100), max(1, im.height * 85 // 100)), Image.Resampling.LANCZOS)

def svg(data, quality):
    text = re.sub(r"<!--.*?-->|<metadata.*?</metadata>", "", data.decode("utf-8-sig"), flags=re.S)
    places = 1 + quality // 25
    round_ = lambda m: f"{float(m[0]):.{places}f}".rstrip("0").rstrip(".") + " "
    # Round numbers only inside geometry attributes.
    text = re.sub(r'(\s(?:d|points)=")([^"]*)"',
                  lambda m: m[1] + re.sub(r"-?\d*\.\d+(?![\deE])", round_, m[2]) + '"', text)
    return re.sub(r">\s+<(?!/?(?:text|tspan))", "><", text).strip().encode()

def compress(data, o):
    quality = min(95, max(5, int(float(o.get("quality") or 75))))
    if b"<svg" in data[:2000]:
        if o.get("target", "none") != "none" or o.get("target_kb"):
            raise ValueError("SVG supports quality only, not a target size.")
        return svg(data, quality), "svg", 0, 0
    im, fmt = load(data, animated=True)
    target = o.get("target", "none")
    low, _, high = ("" if target == "none" else target).rpartition("-")
    high = float(o.get("target_kb") or high or 0)
    low = float(o.get("min_kb") or low or 0)
    keep = bool(o.get("keep_metadata"))
    new = {"jpg": "JPEG", "png": "PNG", "webp": "WEBP"}.get(o.get("format"))
    if new and getattr(im, "n_frames", 1) == 1:
        fmt = new
    if getattr(im, "n_frames", 1) > 1:
        if fmt != "GIF" or high or low:
            raise ValueError("Animated files: only GIF, by quality.")
        frames = [f.convert("RGBA").quantize(max(2, quality * 255 // 100), Image.Quantize.FASTOCTREE)
                  for f in ImageSequence.Iterator(im)]
        durations = [f.info.get("duration", 100) for f in ImageSequence.Iterator(im)]
        out = io.BytesIO()
        frames[0].save(out, "GIF", save_all=True, append_images=frames[1:], duration=durations,
                       loop=im.info.get("loop", 0), disposal=2)
        return out.getvalue(), "gif", *im.size
    if high and low > high:
        raise ValueError("The minimum KB is above the maximum.")
    if high:
        out, w, h = fit_size(im, fmt, int(high * 1024), o.get("scale", True), keep)
    else:
        out, (w, h) = encode(im, fmt, quality, keep), im.size
    if low:
        out = pad(out, fmt, int(low * 1024))
        if high and len(out) > high * 1024:
            raise ValueError("The KB range is too narrow. Widen it.")
    return out, EXT[fmt], w, h
