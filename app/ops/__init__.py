import io, zipfile
from .resize import resize
from .compress import compress
from .edit import crop, rotate, flip, convert, set_dpi

OPS = {f.__name__: f for f in (resize, compress, crop, rotate, flip, convert, set_dpi)}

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
