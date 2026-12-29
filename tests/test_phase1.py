import io
import pytest
from PIL import Image
from app.ops import OPS

def img(fmt="JPEG", size=(120, 80)):
    b = io.BytesIO()
    Image.effect_noise(size, 90).convert("RGB").save(b, fmt)
    return b.getvalue()

def run(tool, data, **o):
    return OPS[tool](data, o)

@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP", "GIF"])
def test_target_never_exceeded(fmt):
    out = run("compress", img(fmt), target_kb=2)[0]
    assert len(out) <= 2048 and Image.open(io.BytesIO(out)).format == fmt

@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_increase_keeps_pixels(fmt):
    data = img(fmt)
    small = run("compress", data, quality=95)[0]
    big = run("compress", data, quality=95, min_kb=200)[0]
    assert 200 * 1024 <= len(big) <= 200 * 1024 + 16
    assert Image.open(io.BytesIO(big)).tobytes() == Image.open(io.BytesIO(small)).tobytes()

def test_range_and_svg():
    assert 20 * 1024 <= len(run("compress", img(), target="20-50")[0]) <= 50 * 1024
    assert b'd="M1.23 ' in run("compress", b'<svg><!--x--><path d="M1.23456 4.00001"/></svg>', quality=25)[0]

@pytest.mark.parametrize("fit", ["crop", "pad", "stretch"])
def test_fit(fit):
    assert run("resize", img(), width=50, height=50, fit=fit)[2:] == (50, 50)

def test_units_presets_and_limit():
    assert run("resize", img(), mode="cm", width=2.54, dpi=200)[2] == 200
    assert run("resize", img(), preset="35x45 mm", dpi=300)[2:] == (413, 531)
    assert len(run("resize", img(), width=100, max_kb=3)[0]) <= 3072

def test_edits():
    assert run("crop", img(), ratio="1:1")[2:] == (80, 80)
    assert run("rotate", img(), angle="90")[2:] == (80, 120)
    assert run("rotate", img(), angle="90", only="portrait")[2:] == (120, 80)
    assert run("flip", img())[2:] == (120, 80)
    assert run("convert", img(), to="webp")[1] == "webp"
    with pytest.raises(ValueError):
        run("crop", img(), width=500, height=5)

@pytest.mark.parametrize("fmt", ["JPEG", "PNG"])
def test_dpi_is_lossless(fmt):
    data = img(fmt)
    new = Image.open(io.BytesIO(run("set_dpi", data, dpi=600)[0]))
    assert round(new.info["dpi"][0]) == 600
    assert new.tobytes() == Image.open(io.BytesIO(data)).tobytes()
