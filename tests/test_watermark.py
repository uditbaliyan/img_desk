import io
import pytest
from PIL import Image
from app.ops import OPS

def png(size, color):
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "PNG")
    return out.getvalue()

def test_watermark():
    body, ext, w, h = OPS["watermark"]([png((100, 80), "white"), png((10, 10), "black")], {"opacity": 100})
    im = Image.open(io.BytesIO(body)).convert("RGB")
    assert (ext, w, h) == ("png", 100, 80)
    assert im.getpixel((75, 55)) == (0, 0, 0) and im.getpixel((5, 5)) == (255, 255, 255)

def test_watermark_needs_logo():
    with pytest.raises(ValueError):
        OPS["watermark"](png((10, 10), "white"), {})
