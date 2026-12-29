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
    elif o["type"] == "file":
        c = f'<input type="file" accept="image/*" {a}>'
    elif o["type"] == "text":
        c = f'<input type="text" {a}>'
    else:
        c = f'<input type="number" min="0" step="any" {a} value="{o.get("value", "")}">'
    return f'<p><label for="{i}">{escape(o["label"])}</label> {c}</p>'

def view(t):
    i, multi = t["id"], " multiple" if t["bulk"] else ""
    return f'''<section id="view-{i}" class="view" data-tool="{i}"{" data-combine" if t.get("combine") else ""}{" data-js" if t.get("js") else ""} hidden>
<h2>{escape(t["title"])}</h2>
<div class="preview">
<div class="drop"><label for="{i}-files">Pick, drop or paste images</label>
<input type="file" id="{i}-files" accept="{t["inputs"]}"{multi}></div>
<ul class="inputs"></ul>
<p class="status" role="status"></p>
<ul class="results"></ul><button type="button" class="zip" hidden>Download all as ZIP</button>
</div>
<div class="panel">
<fieldset><legend>Options</legend>{"".join(field(t, o) for o in t["options"])}</fieldset>
<button type="button" class="run">{escape(t["title"])}</button>
<button type="button" class="cancel" hidden>Cancel</button>
<button type="button" class="reset">Start over</button>
<progress hidden></progress>
</div>
</section>'''

def units():
    rows = [("kb", "KB"), ("mb", "MB"), ("dpi", "DPI"), ("px", "Pixels"), ("cm", "cm"), ("px2", "Pixels"), ("in", "inch")]
    return '<section id="view-units" class="view" hidden><h2>Unit converter</h2>' + "".join(
        f'<p><label for="unit-{i}">{n}</label> <input type="number" step="any" id="unit-{i}" value="{300 if i == "dpi" else ""}"></p>'
        for i, n in rows) + "</section>"

def makers():
    def num(i, n, v=""):
        return f'<p><label for="{i}">{n}</label> <input type="number" id="{i}" value="{v}"></p>'
    def buttons(*pairs):
        return "".join(f'<button type="button" id="{i}">{n}</button> ' for i, n in pairs)
    return f'''<section id="view-sigmake" class="view" hidden><h2>Signature maker</h2>
<p>Draw in the box, or type your name. To upload a signature, use Clean signature.</p>
<canvas id="sig-pad" width="600" height="200" style="max-width:100%;border:1px solid;background:white;touch-action:none"></canvas>
<p><label for="sig-text">Type instead</label> <input id="sig-text"></p>
<p><label for="sig-color">Ink</label> <select id="sig-color"><option>black</option><option>blue</option></select></p>
{num("sig-width", "Pen width (px)", 4)}{buttons(("sig-save", "Download PNG"), ("sig-send", "Set size and KB"), ("sig-clear", "Clear"))}<p id="sig-status" role="status"></p></section>
<section id="view-meme" class="view" hidden><h2>Meme maker</h2>
<p><label for="meme-files">Pick, drop or paste an image</label> <input type="file" id="meme-files" accept="image/*"></p><p id="meme-status" role="status"></p>
<canvas id="meme-canvas" width="0" height="0" style="max-width:100%;touch-action:none"></canvas>
<p><label for="meme-list">Text box</label> <select id="meme-list"></select> {buttons(("meme-add", "Add text"), ("meme-remove", "Remove"))}</p>
<p><label for="meme-text">Text</label> <input id="meme-text"></p>
{num("meme-size", "Size (px)")}{num("meme-x", "Across (%)")}{num("meme-y", "Down (%)")}{buttons(("meme-save", "Download PNG"), ("meme-send", "Compress"))}</section>'''

def background():
    opts = lambda *a: "".join(f"<option>{x}</option>" for x in a)
    return f'''<section id="view-background" class="view" hidden><h2>Remove or change background</h2>
<p><label for="bg-files">Pick, drop or paste a photo</label> <input type="file" id="bg-files" accept="image/*"></p>
<p id="bg-status" role="status">First use downloads about 16 MB. Your photo stays on this device.</p><button type="button" id="bg-cancel" hidden>Cancel</button>
<p><label for="bg-fill">Background</label> <select id="bg-fill">{opts("transparent", "white", "red", "blue", "custom", "blur")}</select> <label for="bg-color">Custom colour</label> <input type="color" id="bg-color" value="#88aacc"></p>
<p><label for="bg-brush">Brush</label> <select id="bg-brush">{opts("erase", "restore")}</select> <label for="bg-size">Size (px)</label> <input type="number" id="bg-size" value="40"></p>
<p><label for="bg-x">Left (px)</label> <input type="number" id="bg-x"> <label for="bg-y">Top (px)</label> <input type="number" id="bg-y"> <button type="button" id="bg-dab">Brush at point</button></p>
<canvas id="bg-canvas" width="0" height="0" style="max-width:100%;touch-action:none"></canvas>
<p><button type="button" id="bg-save">Download PNG</button> <button type="button" id="bg-send">Make passport photo</button></p></section>'''

def faces():
    return '''<section id="view-faces" class="view" hidden><h2>Blur faces</h2>
<p><label for="face-file">Photo</label> <input type="file" id="face-file" accept="image/*"></p><p id="face-status" role="status"></p><button type="button" id="face-cancel" hidden>Cancel</button>
<canvas id="face-canvas" width="0" height="0" style="max-width:100%;touch-action:none"></canvas>
<ul id="face-list"></ul><p>Drag to add a box (number plates), or use numbers: <input id="face-box" aria-label="left,top,width,height" placeholder="left,top,width,height"> <button type="button" id="face-add">Add box</button></p>
<p><button type="button" id="face-save">Download PNG</button></p></section>'''

def handwriting():
    return '''<section id="view-handwriting" class="view" hidden><h2>Text to handwriting</h2>
<p><label for="hw-text">Text</label><br><textarea id="hw-text" rows="8" cols="50"></textarea></p>
<p><label for="hw-paper">Paper</label> <select id="hw-paper"><option>ruled</option><option>plain</option></select> <label for="hw-size">Size (px)</label> <input type="number" id="hw-size" value="42"> <label for="hw-ink">Ink</label> <input type="color" id="hw-ink" value="#1a237e"></p>
<p><button type="button" id="hw-run">Make pages</button> <button type="button" id="hw-pdf">Continue to PDF</button></p><p id="hw-status" role="status"></p><div id="hw-pages"></div></section>'''

EXTRA = [("sigmake", "Exam and ID", "Signature maker"), ("meme", "Create", "Meme maker"),
         ("background", "AI", "Remove background"), ("faces", "AI", "Blur faces"),
         ("handwriting", "Create", "Text to handwriting"), ("units", "Convert", "Unit converter")]

def links(css=""):
    groups = {}
    for i, g, title in [(t["id"], t["group"], t["title"]) for t in TOOLS] + EXTRA:
        groups.setdefault(g, []).append(f'<a{css} href="#{i}">{escape(title)}</a>')
    return groups

def home():
    body = "".join(f'<div class="group"><h3>{g}</h3><div class="grid">{"".join(a)}</div></div>'
                   for g, a in links(' class="card"').items())
    return f'''<section id="view-home" class="view"><h2>Every image tool, right on your device</h2>
<input type="search" id="search" placeholder="Search tools" aria-label="Search tools">
{body}<p id="no-match" hidden>No tool matches. Try a shorter word.</p></section>'''

def build():
    nav = "".join(f'<div><h3>{g}</h3>{"".join(a)}</div>' for g, a in links().items())
    Path("index.html").write_text(f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Image Desk</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700&family=Red+Hat+Text:wght@600&display=swap"><link rel="stylesheet" href="assets/style.css"></head>
<body><header><div class="bar"><a class="brand" href="#home">Image Desk</a><p class="privacy">Your files stay on this device.</p><details id="menu"><summary>All tools</summary><nav>{nav}</nav></details><button type="button" id="theme">Dark mode</button></div></header>
<main>{home()}{"".join(map(view, TOOLS))}{makers()}{background()}{faces()}{handwriting()}{units()}</main>
<script type="module" src="assets/js/ui.js"></script><script type="module" src="assets/js/app.js"></script><script type="module" src="assets/js/box.js"></script><script type="module" src="assets/js/make.js"></script><script type="module" src="assets/js/bg.js"></script><script type="module" src="assets/js/handwriting.js"></script><script type="module" src="assets/js/faces.js"></script></body></html>
''')

if __name__ == "__main__":
    build()
