import io, zipfile
import pytest
from PIL import Image
from app.ops import make_zip, resize

def img(fmt="PNG", size=(40, 20), **kw):
    b = io.BytesIO()
    Image.new("RGB", size, "red").save(b, fmt, **kw)
    return b.getvalue()

@pytest.mark.parametrize("opts,size", [
    ({"mode": "percent", "percent": 50}, (20, 10)),
    ({"width": 10}, (10, 5)),
    ({"height": 10}, (20, 10)),
    ({"width": 10, "height": 10}, (10, 5)),
    ({"width": 10, "height": 10, "lock": False}, (10, 10)),
])
def test_sizes(opts, size):
    out, ext, w, h = resize(img(), opts)
    assert (w, h) == size == Image.open(io.BytesIO(out)).size and ext == "png"

@pytest.mark.parametrize("keep", [True, False])
def test_orientation_and_metadata(keep):
    exif = Image.Exif()
    exif[274], exif[271] = 6, "Cam"
    out, *_ = resize(img("JPEG", exif=exif.tobytes()), {"mode": "percent", "percent": 100, "keep_metadata": keep})
    result = Image.open(io.BytesIO(out))
    assert result.size == (20, 40)
    assert result.getexif().get(274) is None
    assert result.getexif().get(271) == ("Cam" if keep else None)

@pytest.mark.parametrize("data,opts", [(b"junk", {"width": 5}), (img(), {}), (img(), {"mode": "percent", "percent": -1})])
def test_errors(data, opts):
    with pytest.raises(ValueError):
        resize(data, opts)

def test_zip_duplicates():
    z = zipfile.ZipFile(io.BytesIO(make_zip([("a.png", b"1"), ("a.png", b"2")])))
    assert z.namelist() == ["a.png", "a-2.png"]
