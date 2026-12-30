// Remove, blur or recolour a background with U2-Net (small). Runs on this device.
const $ = (id) => document.getElementById(id);
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
const view = $("view-background"), canvas = $("bg-canvas"), ctx = canvas.getContext("2d");
const make = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const say = (t) => { $("bg-status").textContent = t; };
let image, mask, session, abort, job = 0, down = false;

async function load(signal) {
  if (session) return session;
  const res = await fetch(new URL("../models/u2netp.onnx", import.meta.url), { signal });
  if (!res.ok) throw new Error("Could not download the model. Reload and try again.");
  const total = +res.headers.get("content-length") || 4574861, parts = [];
  let got = 0;
  for (const r = res.body.getReader(); ;) {
    const { done, value } = await r.read();
    if (done) break;
    parts.push(value); got += value.length;
    say(`Downloading model: ${(got / 1048576).toFixed(1)} of ${(total / 1048576).toFixed(1)} MB`);
  }
  say("Loading the AI engine (about 11 MB the first time)…");
  const ort = await import(ORT + "ort.wasm.min.mjs");
  ort.env.wasm.wasmPaths = ORT;
  ort.env.wasm.numThreads = 1;
  const s = await ort.InferenceSession.create(await new Blob(parts).arrayBuffer());
  return (session = { s, ort });
}

async function predict({ s, ort }) {
  const n = 320, small = make(n, n), x = small.getContext("2d");
  x.fillStyle = "white"; x.fillRect(0, 0, n, n); x.drawImage(image, 0, 0, n, n);
  const px = x.getImageData(0, 0, n, n).data, input = new Float32Array(3 * n * n);
  let max = 1;
  for (let i = 0; i < px.length; i += 4) max = Math.max(max, px[i], px[i + 1], px[i + 2]);
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  for (let i = 0; i < n * n; i++)
    for (let c = 0; c < 3; c++) input[c * n * n + i] = (px[i * 4 + c] / max - mean[c]) / std[c];
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, n, n]) });
  const m = out[s.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity;
  for (const v of m) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const img = x.createImageData(n, n);
  for (let i = 0; i < n * n; i++) img.data[i * 4 + 3] = 255 * (m[i] - lo) / (hi - lo || 1);
  x.putImageData(img, 0, 0);
  return small;
}

function draw() {
  if (!mask) return;
  const { width: w, height: h } = canvas, fg = make(w, h), f = fg.getContext("2d");
  f.drawImage(image, 0, 0, w, h);
  f.globalCompositeOperation = "destination-in"; f.drawImage(mask, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const bg = $("bg-fill").value;
  if (bg === "blur") {
    const k = 40 / Math.max(w, h), tiny = make(Math.max(1, w * k), Math.max(1, h * k));
    tiny.getContext("2d").drawImage(image, 0, 0, tiny.width, tiny.height);
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(tiny, 0, 0, w, h);
  } else if (bg === "image") {
    const b = canvas.backdrop;
    if (b) { const k = Math.max(w / b.width, h / b.height); ctx.drawImage(b, (w - b.width * k) / 2, (h - b.height * k) / 2, b.width * k, b.height * k); }
  } else if (bg !== "transparent") {
    ctx.fillStyle = bg === "custom" ? $("bg-color").value : bg; ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(fg, 0, 0);
}

async function open(file) {
  if (!file) return;
  const mine = ++job;
  abort?.abort(); abort = new AbortController();
  mask = null; canvas.width = canvas.height = 0; $("bg-cancel").hidden = false;
  try {
    const next = await createImageBitmap(file).catch(() => { throw new Error("Cannot read this image. Try a JPG or PNG."); });
    const model = await load(abort.signal);
    if (mine !== job) return;
    image = next;
    say("Finding the subject…");
    await new Promise((r) => setTimeout(r, 30));
    const small = await predict(model);
    if (mine !== job) return;
    const k = Math.min(1, 3000 / Math.max(image.width, image.height));
    canvas.width = Math.round(image.width * k); canvas.height = Math.round(image.height * k);
    mask = make(canvas.width, canvas.height);
    mask.getContext("2d").drawImage(small, 0, 0, mask.width, mask.height);
    $("bg-size").value = Math.round(canvas.width / 20);
    draw(); say(`Done: ${canvas.width} × ${canvas.height} px. Drag on the picture to fix edges.`);
  } catch (e) { if (mine === job) say(e.message); }
  if (mine === job) $("bg-cancel").hidden = true;
}

function brush(x, y) {
  if (!mask) return;
  const m = mask.getContext("2d");
  m.globalCompositeOperation = $("bg-brush").value === "erase" ? "destination-out" : "source-over";
  m.beginPath(); m.arc(x, y, (+$("bg-size").value || 20) / 2, 0, 2 * Math.PI); m.fill();
  draw();
}
const point = (e) => { const r = canvas.getBoundingClientRect(); brush((e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height); };
canvas.onpointerdown = (e) => { down = true; canvas.setPointerCapture(e.pointerId); point(e); };
canvas.onpointermove = (e) => { if (down) point(e); };
canvas.onpointerup = canvas.onpointercancel = () => { down = false; };
$("bg-dab").onclick = () => brush(+$("bg-x").value, +$("bg-y").value);
$("bg-fill").onchange = $("bg-color").oninput = draw;
$("bg-files").onchange = (e) => open(e.target.files[0]);
view.ondragover = (e) => e.preventDefault();
view.ondrop = (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); };
addEventListener("paste", (e) => { if (!view.hidden) open(e.clipboardData.files[0]); });
$("bg-cancel").onclick = () => { job++; abort.abort(); $("bg-cancel").hidden = true; say("Cancelled."); };
const save = (go) => mask && canvas.toBlob((blob) => {
  if (go) return dispatchEvent(new CustomEvent("send", { detail: { tool: go, file: new File([blob], "background.png", { type: "image/png" }) } }));
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "background.png" });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$("bg-save").onclick = () => save();
$("bg-send").onclick = () => save("passport");
