import io
import pytest
from PIL import Image, ImageDraw
from app.ops import OPS

def img(size=(200, 120), ink=True):
    im = Image.new("RGB", size, "white")
    if ink:
        ImageDraw.Draw(im).rectangle((50, 40, 149, 59), fill="black")
    b = io.BytesIO()
    im.save(b, "PNG")
    return b.getvalue()

def run(tool, data, **o):
    out = OPS[tool](data, o)
    return out, Image.open(io.BytesIO(out[0]))

def test_edits():
    assert run("border", img(), size=5)[1].size == (210, 130)
    for tool, o in (("text", {"text": "Hi", "color": "red", "position": "tile"}), ("adjust", {"filter": "invert"}),
                    ("blur_area", {"x": 40, "y": 30, "width": 60, "height": 40})):
        im = run(tool, img(), **o)[1]
        assert im.size == (200, 120) and im.convert("RGB").tobytes() != Image.open(io.BytesIO(img())).tobytes()
    assert run("name_date", img(), name="A B", date="01-01-2026")[1].height > 120

def test_signature():
    out, im = run("signature", img(), min_kb=10, max_kb=20)
    assert im.size == (100, 20) and 10 * 1024 <= len(out[0]) <= 20 * 1024
    assert run("signature", img(), background="transparent")[1].mode == "RGBA"
    with pytest.raises(ValueError):
        run("signature", img(ink=False))

@pytest.mark.parametrize("paper,size", [("4x6 inch", (1200, 1800)), ("A4", (2481, 3507))])
def test_sheet(paper, size):
    im = run("sheet", img(), paper=paper)[1]
    assert im.size == size and round(im.info["dpi"][0]) == 300
