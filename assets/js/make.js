// Signature maker and meme maker: canvas only, nothing leaves the device.
const $ = (id) => document.getElementById(id);
const save = (canvas, name, go) => canvas.toBlob((blob) => {
  if (go) return dispatchEvent(new CustomEvent("send", { detail: { tool: go, file: new File([blob], name, { type: "image/png" }) } }));
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// Signature: draw, or type a name. Output is transparent and trimmed.
const pad = $("sig-pad"), pen = pad.getContext("2d");
let down = false;
const wipe = () => pen.clearRect(0, 0, pad.width, pad.height);
const at = (c, e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
pad.onpointerdown = (e) => {
  down = true; pad.setPointerCapture(e.pointerId);
  Object.assign(pen, { lineWidth: +$("sig-width").value || 4, lineCap: "round", lineJoin: "round", strokeStyle: $("sig-color").value });
  pen.beginPath(); pen.moveTo(...at(pad, e)); pen.lineTo(...at(pad, e)); pen.stroke();
};
pad.onpointermove = (e) => { if (down) { pen.lineTo(...at(pad, e)); pen.stroke(); } };
pad.onpointerup = pad.onpointercancel = () => { down = false; };
$("sig-text").oninput = () => {
  wipe();
  Object.assign(pen, { font: "italic 72px cursive", fillStyle: $("sig-color").value, textAlign: "center", textBaseline: "middle" });
  pen.fillText($("sig-text").value, pad.width / 2, pad.height / 2, pad.width - 20);
};
$("sig-clear").onclick = () => { wipe(); $("sig-text").value = ""; $("sig-status").textContent = ""; };
function trimmed() {
  const { data, width } = pen.getImageData(0, 0, pad.width, pad.height);
  let l = width, t = pad.height, r = -1, b = -1;
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue;
    const x = (i >> 2) % width, y = Math.floor((i >> 2) / width);
    l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y);
  }
  $("sig-status").textContent = r < 0 ? "Draw or type a signature first." : "";
  if (r < 0) return null;
  const out = Object.assign(document.createElement("canvas"), { width: r - l + 1, height: b - t + 1 });
  out.getContext("2d").drawImage(pad, l, t, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}
$("sig-save").onclick = () => { const c = trimmed(); if (c) save(c, "signature.png"); };
$("sig-send").onclick = () => { const c = trimmed(); if (c) save(c, "signature.png", "signature"); };

// Meme: drag a text, or set its position in the number fields.
const view = $("view-meme"), canvas = $("meme-canvas"), ctx = canvas.getContext("2d");
let image, texts = [], held;
const cur = () => texts[$("meme-list").selectedIndex];
function draw() {
  if (!image) return;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const t of texts) {
    Object.assign(ctx, { font: `bold ${t.size}px Impact, "Arial Black", sans-serif`, textAlign: "center", textBaseline: "middle", lineWidth: t.size / 8, lineJoin: "round", strokeStyle: "black", fillStyle: "white" });
    const x = canvas.width * t.x / 100, y = canvas.height * t.y / 100;
    ctx.strokeText(t.text, x, y); ctx.fillText(t.text, x, y);
    t.half = ctx.measureText(t.text).width / 2;
  }
}
function sync() {
  const t = cur();
  for (const k of ["text", "size", "x", "y"]) $(`meme-${k}`).value = t?.[k] ?? "";
}
function list(select) {
  $("meme-list").replaceChildren(...texts.map((t, i) => new Option(`${i + 1}: ${t.text}`)));
  $("meme-list").selectedIndex = select;
  sync(); draw();
}
const add = (y) => { texts.push({ text: "YOUR TEXT", size: Math.max(12, Math.round(canvas.width / 12)), x: 50, y }); list(texts.length - 1); };
async function open(file) {
  if (!file) return;
  const next = await createImageBitmap(file).catch(() => null);
  if (!next) return void ($("meme-status").textContent = "Cannot read this image. Try a JPG or PNG.");
  image?.close(); image = next;
  const k = Math.min(1, 3000 / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * k); canvas.height = Math.round(image.height * k);
  $("meme-status").textContent = `${canvas.width} × ${canvas.height} px`;
  texts = []; add(10); add(90);
}
$("meme-files").onchange = (e) => open(e.target.files[0]);
view.ondragover = (e) => e.preventDefault();
view.ondrop = (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); };
addEventListener("paste", (e) => { if (!view.hidden) open(e.clipboardData.files[0]); });
$("meme-add").onclick = () => { if (image) add(50); };
$("meme-remove").onclick = () => { texts.splice($("meme-list").selectedIndex, 1); list(0); };
$("meme-list").onchange = sync;
for (const k of ["text", "size", "x", "y"]) $(`meme-${k}`).oninput = (e) => {
  const t = cur(); if (!t) return;
  t[k] = k === "text" ? e.target.value : +e.target.value;
  if (k === "text") $("meme-list").selectedOptions[0].text = `${$("meme-list").selectedIndex + 1}: ${t.text}`;
  draw();
};
canvas.onpointerdown = (e) => {
  const [px, py] = at(canvas, e);
  const i = texts.findLastIndex((t) => Math.abs(px - canvas.width * t.x / 100) <= t.half && Math.abs(py - canvas.height * t.y / 100) <= t.size / 2);
  if (i < 0) return;
  held = texts[i]; $("meme-list").selectedIndex = i; sync(); canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  if (!held) return;
  const [px, py] = at(canvas, e);
  held.x = Math.round(px / canvas.width * 100); held.y = Math.round(py / canvas.height * 100);
  sync(); draw();
};
canvas.onpointerup = canvas.onpointercancel = () => { held = null; };
$("meme-save").onclick = () => { if (image) save(canvas, "meme.png"); };
$("meme-send").onclick = () => { if (image) save(canvas, "meme.png", "compress"); };
