import io
import pytest
from PIL import Image
from app.ops import OPS

def img(w=300, h=200, fmt="JPEG"):
    b = io.BytesIO()
    Image.new("RGB", (w, h), "red").save(b, fmt)
    return b.getvalue()

def opened(r):
    return Image.open(io.BytesIO(r[0]))

def test_passport():
    im = opened(OPS["passport"](img(), {"size": "35x45 mm", "angle": "5", "dx": "10"}))
    assert im.size == (413, 531) and round(im.info["dpi"][0]) == 300

def test_signature_size_range():
    r = OPS["signature_size"](img(), {"width": "140", "height": "60", "min_kb": "10", "max_kb": "20"})
    assert opened(r).size == (140, 60) and 10240 <= len(r[0]) <= 20480

def test_to_jpg():
    assert opened(OPS["to_jpg"](img(fmt="PNG"), {})).format == "JPEG"

def test_join_and_collage():
    assert opened(OPS["join"]([img(), img(100, 100)], {"gap": "4"})).size == (254, 100)
    assert opened(OPS["collage"]([img()] * 3, {"cell": "100", "gap": "0"})).size == (200, 200)

def test_photo_signature():
    assert opened(OPS["photo_signature"]([img(200, 300), img(400, 100)], {})).size == (200, 358)
    with pytest.raises(ValueError):
        OPS["photo_signature"]([img()], {})

def test_gif():
    other = io.BytesIO()
    Image.new("RGB", (300, 200), "blue").save(other, "PNG")
    assert opened(OPS["gif"]([img(), other.getvalue()], {})).n_frames == 2

def test_pdf():
    r = OPS["pdf"]([img(), img()], {})
    assert r[0].startswith(b"%PDF") and r[1] == "pdf"
