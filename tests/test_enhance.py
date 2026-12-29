import io
import pytest
from PIL import Image
from app.ops import OPS

@pytest.mark.parametrize("fmt,mode", [("JPEG", "RGB"), ("PNG", "RGBA"), ("PNG", "L")])
def test_enhance_keeps_size_and_alpha(fmt, mode):
    buf = io.BytesIO()
    Image.new(mode, (40, 30), 120 if mode == "L" else (90, 120, 150, 100)[:len(mode)]).save(buf, fmt)
    out, _, w, h = OPS["enhance"](buf.getvalue(), {"denoise": 2, "sharpen": 80, "levels": True})
    im = Image.open(io.BytesIO(out))
    assert (w, h) == im.size == (40, 30)
    if mode == "RGBA":
        assert im.getpixel((0, 0))[3] == 100
