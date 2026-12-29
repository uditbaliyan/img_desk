"""One entry per tool. build.py generates the whole UI from this."""
from .ops.resize import PRESETS

def num(id, label, value=""):
    return {"id": id, "label": label, "type": "number", "value": value}

def pick(id, label, *choices):
    return {"id": id, "label": label, "type": "select", "choices": list(choices)}

def check(id, label, value=False):
    return {"id": id, "label": label, "type": "checkbox", "value": value}

KEEP = check("keep_metadata", "Keep EXIF metadata")

def txt(id, label):
    return {"id": id, "label": label, "type": "text", "value": ""}

def tool(id, group, title, *options, inputs="image/*"):
    return {"id": id, "group": group, "title": title, "inputs": inputs, "bulk": True, "options": list(options)}

def many(*args):
    return {**tool(*args), "combine": True}

def js(*args, **kw):
    return {**tool(*args, **kw), "js": True}

TOOLS = [
    tool("resize", "Resize", "Resize image",
         pick("preset", "Preset", "custom", *PRESETS),
         pick("mode", "Unit", "pixels", "percent", "cm", "mm", "inch"),
         num("width", "Width"), num("height", "Height"), num("percent", "Percent", 50),
         num("dpi", "DPI (cm, mm, inch)", 300),
         pick("fit", "When both sides are given", "inside", "crop", "pad", "stretch"),
         num("max_kb", "Maximum KB (optional)"), KEEP),
    tool("compress", "Compress", "Compress image",
         num("quality", "Quality (5 to 95)", 75),
         pick("target", "Target KB", "none", "5", "10", "20", "50", "100", "200", "500", "1024", "2048", "20-50"),
         num("target_kb", "Custom maximum KB"), num("min_kb", "Increase to at least KB"),
         check("scale", "Allow scaling down", True), KEEP),
    tool("crop", "Edit", "Crop image",
         pick("ratio", "Ratio (centred)", "free", "1:1", "4:3", "3:4", "16:9", "9:16"),
         num("x", "Left (px)", 0), num("y", "Top (px)", 0), num("width", "Width (px)"), num("height", "Height (px)"), KEEP),
    tool("rotate", "Edit", "Rotate image", pick("angle", "Degrees clockwise", "90", "180", "270"),
         pick("only", "Rotate", "all", "landscape", "portrait"), KEEP),
    tool("flip", "Edit", "Flip image", pick("direction", "Direction", "horizontal", "vertical"), KEEP),
    tool("convert", "Convert", "Convert from JPG", pick("to", "To", "png", "gif", "webp"), KEEP, inputs="image/jpeg"),
    tool("set_dpi", "Resize", "Change DPI", num("dpi", "DPI", 300), inputs="image/jpeg,image/png"),
    tool("border", "Edit", "Border and padding", num("size", "Width (px)", 20), pick("color", "Colour", "white", "black", "red", "blue"), KEEP),
    tool("text", "Edit", "Text and watermark", txt("text", "Text"), num("size", "Font size (px)", 32),
         pick("color", "Colour", "white", "black", "red", "blue"), num("opacity", "Opacity (%)", 100),
         pick("position", "Position", "bottom-right", "bottom-left", "top-left", "top-right", "center", "tile"), KEEP),
    tool("name_date", "Exam and ID", "Name and date on photo", txt("name", "Name"), txt("date", "Date"), KEEP),
    tool("adjust", "Edit", "Adjust and filters", num("brightness", "Brightness (%)", 100), num("contrast", "Contrast (%)", 100),
         num("saturation", "Saturation (%)", 100), num("sharpness", "Sharpness (%)", 100),
         pick("filter", "Filter", "none", "grayscale", "sepia", "invert"), KEEP),
    tool("enhance", "Edit", "Enhance photo", num("denoise", "Denoise (0 to 3)", 1),
         num("sharpen", "Sharpen (0 to 300)", 80), check("levels", "Auto levels", True), KEEP),
    tool("blur_area", "Edit", "Blur or pixelate area", pick("style", "Style", "blur", "pixelate"),
         num("x", "Left (px)", 0), num("y", "Top (px)", 0), num("width", "Width (px)"), num("height", "Height (px)"), KEEP),
    tool("signature", "Exam and ID", "Clean signature", num("threshold", "Ink threshold (1 to 255)", 150),
         pick("background", "Background", "white", "transparent"), num("min_kb", "Minimum KB"), num("max_kb", "Maximum KB")),
    tool("sheet", "Exam and ID", "Photo print sheet", pick("paper", "Paper", "4x6 inch", "A4"),
         pick("photo", "Photo size", "35x45 mm", "2x2 inch")),
    tool("passport", "Exam and ID", "Passport photo", pick("size", "Size", "35x45 mm", "2x2 inch"),
         num("zoom", "Zoom (%)", 100), num("angle", "Rotate (degrees)", 0),
         txt("dx", "Move right (%, negative = left)"), txt("dy", "Move down (%, negative = up)")),
    tool("signature_size", "Exam and ID", "Resize signature", pick("mode", "Unit", "pixels", "cm", "mm", "inch"),
         num("width", "Width", 140), num("height", "Height", 60), num("dpi", "DPI (cm, mm, inch)", 200),
         num("min_kb", "Minimum KB"), num("max_kb", "Maximum KB")),
    tool("to_jpg", "Convert", "Convert to JPG", inputs="image/*,.psd,.tif,.tiff"),
    js("pdf_images", "Convert", "PDF to images", pick("to", "Format", "jpg", "png"), num("dpi", "DPI", 150), inputs="application/pdf"),
    js("svg_image", "Convert", "SVG to PNG or JPG", pick("to", "Format", "png", "jpg"), num("width", "Width (px, optional)"), inputs="image/svg+xml"),
    js("heic", "Convert", "HEIC to JPG or PNG", pick("to", "Format", "jpg", "png"), inputs=".heic,.heif"),
    js("ocr", "AI", "Image to text", pick("language", "Language", "English", "Hindi", "English + Hindi")),
    tool("watermark", "Edit", "Image watermark", {"id": "logo", "label": "Watermark image", "type": "file"},
         num("scale", "Width (% of image)", 20), num("opacity", "Opacity (%)", 50),
         pick("position", "Position", "bottom-right", "bottom-left", "top-left", "top-right", "center", "tile"), KEEP),
    many("photo_signature", "Exam and ID", "Merge photo and signature", num("gap", "Gap (px)", 8)),
    many("gif", "Convert", "Images to GIF", num("delay", "Delay (ms)", 500), num("loop", "Plays (0 = forever)", 0),
         num("width", "Width (px, optional)")),
    many("pdf", "Convert", "Images to PDF", pick("page", "Page", "A4", "Letter", "fit"), num("margin", "Margin (mm)", 10)),
    many("collage", "Create", "Collage", num("columns", "Columns", 2), num("cell", "Cell size (px)", 600),
         num("gap", "Gap (px)", 10), pick("color", "Background", "white", "black", "red", "blue")),
    many("join", "Create", "Join images", pick("direction", "Direction", "side by side", "stacked"),
         num("gap", "Gap (px)", 0), pick("color", "Gap colour", "white", "black", "red", "blue")),
]
