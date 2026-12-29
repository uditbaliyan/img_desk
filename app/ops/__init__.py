import io, zipfile
from .resize import resize
from .compress import compress
from .edit import crop, rotate, flip, convert, set_dpi, enhance
from .design import border, text, name_date, adjust, blur_area, signature, sheet, watermark
from .combine import passport, signature_size, to_jpg, join, photo_signature, collage, gif, pdf

OPS = {f.__name__: f for f in (resize, compress, crop, rotate, flip, convert, set_dpi, enhance,
    border, text, watermark, name_date, adjust, blur_area, signature, sheet,
    passport, signature_size, to_jpg, join, photo_signature, collage, gif, pdf)}

def make_zip(files):
    """files: list of (name, bytes). Duplicate names get a number."""
    out, seen = io.BytesIO(), set()
    with zipfile.ZipFile(out, "w") as z:
        for name, data in files:
            stem, dot, ext = name.rpartition(".")
            new, i = name, 1
            while new in seen:
                i += 1
                new = f"{stem}-{i}{dot}{ext}"
            seen.add(new)
            z.writestr(new, bytes(data))
    return out.getvalue()
