// Detect faces on this device; pixelate the ticked boxes.
const $ = (id) => document.getElementById(`face-${id}`);
const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.20";
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
const canvas = $("canvas"), ctx = canvas.getContext("2d");
let detector, image, boxes = [], start, job = 0;
const say = (t) => { $("status").textContent = t; };

async function load() {
  return (detector ??= (async () => {
    const { FaceDetector, FilesetResolver } = await import(CDN + "/vision_bundle.mjs");
    const files = await FilesetResolver.forVisionTasks(CDN + "/wasm");
    return FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: "IMAGE" });
  })().catch((e) => { detector = null; throw e; }));
}
function draw(outline = true) {
  if (!image) return;
  ctx.drawImage(image, 0, 0);
  for (const b of boxes) {
    if (b.on) {
      const cell = Math.max(b.w, b.h) / (+canvas.dataset.cells || 8);
      const small = new OffscreenCanvas(Math.max(1, Math.round(b.w / cell)), Math.max(1, Math.round(b.h / cell)));
      small.getContext("2d").drawImage(image, b.x, b.y, b.w, b.h, 0, 0, small.width, small.height);
      ctx.imageSmoothingEnabled = !!canvas.dataset.smooth;
      ctx.drawImage(small, b.x, b.y, b.w, b.h);
      ctx.imageSmoothingEnabled = true;
    }
    if (outline) { ctx.strokeStyle = "red"; ctx.lineWidth = Math.max(2, canvas.width / 300); ctx.strokeRect(b.x, b.y, b.w, b.h); }
  }
}
function list() {
  $("list").replaceChildren(...boxes.map((b, i) => {
    const li = document.createElement("li"), label = document.createElement("label");
    const tick = Object.assign(document.createElement("input"), { type: "checkbox", checked: b.on, onchange: () => { b.on = tick.checked; draw(); } });
    label.append(tick, ` Area ${i + 1}`); li.append(label); return li;
  }));
  draw();
}
function add(x, y, w, h) {
  const l = Math.max(0, x), t = Math.max(0, y);
  w = Math.min(canvas.width, x + w) - l; h = Math.min(canvas.height, y + h) - t;
  if (w > 3 && h > 3) boxes.push({ x: l, y: t, w, h, on: true });
  list();
}
$("file").onchange = async () => {
  const file = $("file").files[0], mine = ++job;
  if (!file) return;
  const next = await createImageBitmap(file).catch(() => null);
  if (mine !== job) return;
  if (!next) return say("Cannot read this image.");
  image = next; canvas.width = image.width; canvas.height = image.height; boxes = []; list();
  say("Loading face detector (first time only, several MB)…"); $("cancel").hidden = false;
  try {
    const found = (await load()).detect(image).detections;
    if (mine !== job) return;
    for (const { boundingBox: b } of found) add(b.originX, b.originY, b.width, b.height);
    say(`${found.length} face(s) found. Check the photo and add any that were missed.`);
  } catch { if (mine === job) say("Face detector failed to load. You can still add boxes by hand."); }
  if (mine === job) $("cancel").hidden = true;
};
$("cancel").onclick = () => { job++; $("cancel").hidden = true; say("Detection cancelled. Add boxes by hand."); };
const at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height]; };
canvas.onpointerdown = (e) => { start = at(e); canvas.setPointerCapture(e.pointerId); };
canvas.onpointerup = (e) => {
  if (!start) return;
  const [x, y] = at(e), [a, b] = start;
  start = null;
  add(Math.min(a, x), Math.min(b, y), Math.abs(x - a), Math.abs(y - b));
};
$("add").onclick = () => { const v = $("box").value.split(",").map(Number); if (image && v.length === 4 && v.every(Number.isFinite)) add(...v); };
$("save").onclick = () => {
  if (!image) return;
  draw(false);
  canvas.toBlob((blob) => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "blurred.png" });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  draw();
};
