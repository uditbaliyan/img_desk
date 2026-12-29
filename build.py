from html import escape
from pathlib import Path
from app.registry import TOOLS

def field(t, o):
    i = f'{t["id"]}-{o["id"]}'
    a = f'id="{i}" name="{o["id"]}"'
    if o["type"] == "select":
        c = f'<select {a}>' + "".join(f"<option>{x}</option>" for x in o["choices"]) + "</select>"
    elif o["type"] == "checkbox":
        c = f'<input type="checkbox" {a}{" checked" if o["value"] else ""}>'
    elif o["type"] == "text":
        c = f'<input type="text" {a}>'
    else:
        c = f'<input type="number" min="0" step="any" {a} value="{o.get("value", "")}">'
    return f'<p><label for="{i}">{escape(o["label"])}</label> {c}</p>'

def view(t):
    i, multi = t["id"], " multiple" if t["bulk"] else ""
    return f'''<section id="view-{i}" class="view" data-tool="{i}"{" data-combine" if t.get("combine") else ""} hidden>
<h2>{escape(t["title"])}</h2>
<div class="drop"><label for="{i}-files">Pick, drop or paste images</label>
<input type="file" id="{i}-files" accept="{t["inputs"]}"{multi}></div>
<ul class="inputs"></ul>
<fieldset><legend>Options</legend>{"".join(field(t, o) for o in t["options"])}</fieldset>
<button type="button" class="run">{escape(t["title"])}</button>
<button type="button" class="cancel" hidden>Cancel</button>
<button type="button" class="reset">Start over</button>
<progress hidden></progress><p class="status" role="status"></p>
<ul class="results"></ul><button type="button" class="zip" hidden>Download all as ZIP</button>
</section>'''

def units():
    rows = [("kb", "KB"), ("mb", "MB"), ("dpi", "DPI"), ("px", "Pixels"), ("cm", "cm"), ("px2", "Pixels"), ("in", "inch")]
    return '<section id="view-units" class="view" hidden><h2>Unit converter</h2>' + "".join(
        f'<p><label for="unit-{i}">{n}</label> <input type="number" step="any" id="unit-{i}" value="{300 if i == "dpi" else ""}"></p>'
        for i, n in rows) + "</section>"

def build():
    nav = "".join(f'<a href="#{t["id"]}">{escape(t["title"])}</a>' for t in TOOLS) + '<a href="#units">Unit converter</a>'
    Path("index.html").write_text(f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Image Desk</title><link rel="stylesheet" href="assets/style.css"></head>
<body><header><h1>Image Desk</h1><p>Your files stay on this device.</p><nav>{nav}</nav></header>
<main>{"".join(map(view, TOOLS))}{units()}</main>
<script type="module" src="assets/js/app.js"></script><script type="module" src="assets/js/box.js"></script></body></html>
''')

if __name__ == "__main__":
    build()
