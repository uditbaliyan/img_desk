"""One entry per tool. build.py generates the whole UI from this."""
TOOLS = [{
    "id": "resize", "group": "Resize", "title": "Resize image",
    "inputs": "image/*", "bulk": True,
    "options": [
        {"id": "mode", "label": "Resize by", "type": "select", "choices": ["pixels", "percent"]},
        {"id": "width", "label": "Width (px)", "type": "number"},
        {"id": "height", "label": "Height (px)", "type": "number"},
        {"id": "percent", "label": "Percent", "type": "number", "value": 50},
        {"id": "lock", "label": "Lock aspect ratio", "type": "checkbox", "value": True},
        {"id": "keep_metadata", "label": "Keep EXIF metadata", "type": "checkbox", "value": False},
    ],
}]
