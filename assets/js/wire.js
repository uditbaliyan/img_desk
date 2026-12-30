// Connects the designed pages to the Python image engine in worker.js.
const q = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
const page = location.pathname.split("/").pop().replace(/(\.html)?$/, "");
if (/compress_image_loaded/.test(location.pathname) && innerWidth < 768) location.replace("compress_image_mobile.html");
const main = q("main") ?? document.body;
const primary = q('[data-component-id="button-primary"]') ?? (location.pathname.includes("compress_image_mobile") ? [...main.querySelectorAll("button")].at(-1) : null), label = primary?.querySelector("span:last-child") ?? primary;
const picker = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", hidden: true });
document.body.append(picker);
let file, bitmap, worker;

// Carries the picked file from the empty page to the loaded page.
const store = (value, key = "file") => new Promise((ok, fail) => {
  const open = indexedDB.open("image-desk", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("f");
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction("f", "readwrite"), s = tx.objectStore("f");
    const r = value ? s.put(value, key) : s.get(key);
    tx.oncomplete = () => ok(r.result);
    tx.onerror = () => fail(tx.error);
  };
});
let queue = Promise.resolve();
const engine = (...job) => { const next = queue.then(() => runJob(...job)); queue = next.catch(() => {}); return next; };
const runJob = (tool, data, options) => new Promise((ok, fail) => {
  worker ??= new Worker(new URL("worker.js", import.meta.url), { type: "module" });
  worker.onmessage = ({ data: m }) => (m.ok ? ok(m.value) : fail(new Error(m.error)));
  worker.onerror = () => { worker = null; fail(new Error("The image engine stopped. Check your connection and try again.")); };
  worker.postMessage({ type: "run", tool, data, options });
});
const size = (n) => (n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`);
const message = document.createElement("p");
message.setAttribute("role", "status");
primary?.after(message);

// Swap the mockup's sample name, size and dimensions for the real ones.
let shown = ["alpine_valley_raw.jpg", "2.4 MB", "2,458 KB", "4000 × 3000", "4000x3000"];
function relabel() {
  const next = [file.name, size(file.size), `${Math.round(file.size / 1024)} KB`, `${bitmap.width} × ${bitmap.height}`, `${bitmap.width}x${bitmap.height}`];
  const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  for (let t; (t = walk.nextNode());)
    t.data = shown.reduce((s, old, i) => s.replaceAll(old, next[i]), t.data)
      .replace(/~48 KB est\./, "not run yet").replace(/Estimated reduction: ~\d+%/, "");
  shown = next;
}
async function load(f) {
  const next = await createImageBitmap(f).catch(() => null);
  if (!next) return void (message.textContent = "Cannot read this image. Try a JPG or PNG.");
  file = f; bitmap = next; message.textContent = "";
  relabel();
  const url = URL.createObjectURL(f);
  for (const img of [...main.querySelectorAll("img")]) { img.src = url; img.style.objectFit = "contain"; }
  tools[page]?.loaded?.();
}
async function choose(f) {
  if (!f) return;
  if (page !== "compress_image_empty") return load(f);
  try { await store(f); location.href = "compress_image_loaded.html"; }
  catch { alert("This browser blocked local storage, so the file cannot be opened."); }
}
picker.onchange = () => choose(picker.files[0]);
addEventListener("paste", (e) => choose(e.clipboardData.files[0]));
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); choose(e.dataTransfer.files[0]); });

let unit = "KB";
const num = (id) => q(`#${id}`).value;
const flipped = (id) => q(`#${id}`).getAttribute("aria-pressed") === "true";
let turn = 0, drag;
const box = () => ["x", "y", "w", "h"].map((k) => +num(`crop-${k}`));
function drawCrop() {
  if (!bitmap) return;
  const c = Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height }), g = c.getContext("2d");
  const [x, y, w, h] = box();
  g.drawImage(bitmap, 0, 0);
  g.fillStyle = "#0008"; g.beginPath(); g.rect(0, 0, c.width, c.height); g.rect(x, y, w, h); g.fill("evenodd");
  g.strokeStyle = "#fff"; g.lineWidth = Math.max(2, c.width / 250); g.strokeRect(x, y, w, h);
  q("main img").src = c.toDataURL("image/jpeg", 0.85);
}
function setBox(...v) { ["x", "y", "w", "h"].forEach((k, i) => { q(`#crop-${k}`).value = Math.round(v[i]); }); drawCrop(); }

const pressed = (names) => all("main button").filter((b) => names.includes(b.textContent.trim()));
// Pages whose preview is the real engine output.
let timer, latest = 0, dx = 0, dy = 0, custom;
function preview() {
  if (!file) return;
  clearTimeout(timer);
  const id = ++latest;
  timer = setTimeout(async () => {
    try {
      const [out] = await engine(tool.name, new Uint8Array(await file.arrayBuffer()), tool.options());
      if (id !== latest) return;
      const img = q(tool.image);
      img.src = URL.createObjectURL(new Blob([out]));
      img.style.objectFit = "contain";
      message.textContent = "";
    } catch (e) { message.textContent = e.message; }
  }, 250);
}

const tools = {
  compress_image_mobile: { name: "compress", options: () => ({
    target_kb: num("m-target") * (unit === "MB" ? 1024 : 1),
    format: num("m-format"), scale: q('input[type="checkbox"]').checked }) },
  print_sheet: { name: "sheet", image: "#sheet-result",
    options: () => ({ paper: pressed(["A4"])[0].getAttribute("aria-pressed") === "true" ? "A4" : "4x6 inch",
      copies: num("copies-count"), guides: q('main input[type="checkbox"]').checked }),
    loaded() {
      if (!q("#sheet-result")) {
        let grid = q("main img").parentElement;
        while (grid.querySelectorAll("img").length < 8) grid = grid.parentElement;
        const img = Object.assign(document.createElement("img"), { id: "sheet-result", alt: "Print sheet preview" });
        img.style.cssText = "width:100%;max-height:70vh";
        grid.replaceChildren(img);
      }
      preview();
    } },
  passport_photo: { name: "passport", image: "#passport-img",
    options: () => ({
      size: pressed(["2x2 inch"])[0]?.getAttribute("aria-pressed") === "true" ? "2x2 inch" : "35x45 mm",
      zoom: num("pp-zoom"), angle: num("pp-rotate"), dx, dy,
      ...(custom ? { size: "custom", width: custom[0].value, height: custom[1].value } : {}) }),
    loaded() { dx = dy = 0; preview(); } },
  signature_tool: { name: "signature", image: "#sig-result",
    options: () => {
      const exam = all("main button[aria-pressed]").find((b) => b.textContent.includes("140x60"));
      return { threshold: num("sig-threshold"),
        background: pressed(["Transparent"])[0].getAttribute("aria-pressed") === "true" ? "transparent" : "white",
        ...(exam?.getAttribute("aria-pressed") === "true" ? { width: 140, height: 60, min_kb: 10, max_kb: 20 } : {}) };
    },
    loaded() {
      if (!q("#sig-result")) {
        const img = Object.assign(document.createElement("img"), { id: "sig-result", alt: "Cleaned signature" });
        img.style.cssText = "max-width:100%;max-height:100%";
        q('svg[aria-label^="Cleaned"]').replaceWith(img);
      }
      preview();
    } },
  compress_image_loaded: { name: "compress", options: () => ({
    target_kb: num("target-size-input") * (unit === "MB" ? 1024 : 1),
    format: num("output-format"), scale: q('main input[type="checkbox"]').checked }) },
  resize_image: { name: "resize", options: () => {
    const percent = q("#tab-by-percent").getAttribute("aria-selected") === "true";
    const fit = all("main button[aria-pressed=true]").map((b) => b.textContent.trim().toLowerCase()).find((t) => ["crop", "pad", "stretch"].includes(t));
    const u = num("resize-unit");
    return { mode: percent ? "percent" : { px: "pixels", in: "inch" }[u] ?? u, percent: num("resize-percent"),
      width: num("resize-width"), height: num("resize-height"), dpi: num("resize-dpi"), max_kb: num("resize-max-kb"), fit: fit ?? "inside" };
  } },
  crop_image: { name: "crop",
    options: () => { const [x, y, width, height] = box(); return { x, y, width, height }; },
    loaded() {
      const img = q("main img");
      while (img.nextElementSibling) img.nextElementSibling.remove();
      img.style.touchAction = "none"; img.draggable = false;
      const point = (e) => {
        const r = img.getBoundingClientRect(), k = Math.min(r.width / bitmap.width, r.height / bitmap.height);
        const at = (v, gap, max) => Math.min(max, Math.max(0, (v - gap) / k));
        return [at(e.clientX - r.left, (r.width - bitmap.width * k) / 2, bitmap.width), at(e.clientY - r.top, (r.height - bitmap.height * k) / 2, bitmap.height)];
      };
      img.onpointerdown = (e) => { drag = point(e); img.setPointerCapture(e.pointerId); };
      img.onpointerup = (e) => {
        if (!drag) return;
        const [x, y] = point(e), [a, b] = drag; drag = null;
        if (Math.abs(x - a) > 4 && Math.abs(y - b) > 4) setBox(Math.min(a, x), Math.min(b, y), Math.abs(x - a), Math.abs(y - b));
      };
      setBox(0, 0, bitmap.width, bitmap.height);
    } },
  rotate_and_flip: { name: "rotate", options: () => ({
    angle: turn + +num("angle-slider"), flip_h: flipped("flip-h-btn"), flip_v: flipped("flip-v-btn") }) },
};

const tool = tools[page];
all("main button").filter((b) => b.textContent.includes("add_photo_alternate")).forEach((b) => { b.onclick = () => picker.click(); });
if (page === "compress_image_empty") {
  const input = q("main input[type=file]");
  input.onchange = () => choose(input.files[0]);
}
if (tool) {
  primary.onclick = async () => {
    if (!file) return page === "signature_tool" && main.querySelector("canvas") ? void (message.textContent = "Draw or type your signature first.") : picker.click();
    const text = label.textContent;
    primary.disabled = true; label.textContent = "Working…";
    message.textContent = "The first run downloads the image engine (about 10 MB).";
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const options = tool.options();
      const [out, ext, w, h] = await engine(tool.name, data, options);
      if (tool.name === "compress") {
        const result = new File([out], `${file.name.replace(/\.[^.]+$/, "")}-compressed.${ext}`, { type: `image/${ext === "jpg" ? "jpeg" : ext}` });
        await store({ file: result, from: file.size, target: options.target_kb, w, h }, "result");
        location.href = "compress_image_done.html";
        return;
      }
      const a = Object.assign(document.createElement("a"), { download: `${file.name.replace(/\.[^.]+$/, "")}-${w}x${h}.${ext}`,
        href: URL.createObjectURL(new Blob([out])) });
      a.textContent = `Download ${a.download} (${size(out.length)})`;
      a.style.textDecoration = "underline";
      message.replaceChildren(a);
      a.click();
    } catch (e) { message.textContent = e.message; }
    primary.disabled = false; label.textContent = text;
  };
}
// Controls the mockup scripts do not track.
const unitButtons = [...main.querySelectorAll("button")].filter((b) => ["KB", "MB"].includes(b.textContent.trim()));
if (page === "compress_image_mobile") [...main.querySelectorAll("button")].filter((b) => /^\s*\d+ KB\s*$/.test(b.textContent))
  .forEach((b) => b.addEventListener("click", () => { q("#m-target").value = parseInt(b.textContent, 10); unitButtons[0]?.click(); }));
const fitButtons = all("main button").filter((b) => ["Crop", "Pad", "Stretch"].includes(b.textContent.trim()) && b !== primary);
for (const group of [unitButtons, page === "resize_image" ? fitButtons : []])
  for (const b of group) b.addEventListener("click", () => {
    if (group === unitButtons) unit = b.textContent.trim();
    for (const o of group) {
      if (o.className !== b.className && b.getAttribute("aria-pressed") !== "true") [o.className, b.className] = [b.className, o.className];
      o.setAttribute("aria-pressed", String(o === b));
    }
  });
q("#rot-left-btn")?.addEventListener("click", () => { turn -= 90; });
q("#rot-right-btn")?.addEventListener("click", () => { turn += 90; });
q("#rot-180-btn")?.addEventListener("click", () => { turn += 180; });
if (page === "crop_image") {
  all("#crop-x,#crop-y,#crop-w,#crop-h").forEach((i) => i.addEventListener("input", drawCrop));
  q("#crop-reset-btn").addEventListener("click", () => bitmap && setBox(0, 0, bitmap.width, bitmap.height));
  const ratios = { "1:1": 1, "4:3": 4 / 3, "16:9": 16 / 9, "35x45 mm": 35 / 45 };
  all("main button").forEach((b) => {
    const r = ratios[b.textContent.trim()];
    if (r) b.addEventListener("click", () => {
      if (!bitmap) return;
      const w = Math.min(bitmap.width, bitmap.height * r), h = w / r;
      setBox((bitmap.width - w) / 2, (bitmap.height - h) / 2, w, h);
    });
  });
}
if (page === "compress_image_loaded" || page === "compress_image_mobile") store().then((f) => f && load(f)).catch(() => {});
// Keep the physical size the same when the unit changes (1200 px must not become 1200 cm).
if (page === "resize_image") {
  let previous = num("resize-unit");
  q("#resize-unit").addEventListener("change", () => {
    const next = num("resize-unit"), dpi = +num("resize-dpi") || 300;
    const px = { px: 1, inch: dpi, cm: dpi / 2.54, mm: dpi / 25.4 };
    for (const id of ["resize-width", "resize-height"]) {
      const v = num(id) * px[previous] / px[next];
      q(`#${id}`).value = next === "px" ? Math.round(v) : +v.toFixed(2);
    }
    previous = next;
    q("#resize-width").dispatchEvent(new Event("input"));
  });
}

// Size and background choices: move the selected style to the clicked button.
if (["passport_photo", "signature_tool", "print_sheet"].includes(page))
  for (const names of [["35x45 mm", "2x2 inch"], ["Transparent", "White"], ["4x6 inch", "A4"]]) {
    const group = pressed(names);
    for (const b of group) b.addEventListener("click", () => {
      const on = group.find((o) => o.getAttribute("aria-pressed") === "true");
      if (on && on !== b) [on.className, b.className] = [b.className, on.className];
      group.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      const frame = q("#passport-frame");
      if (frame) frame.style.aspectRatio = names[0] === "35x45 mm" && b === group[1] ? "1" : "35 / 45";
      preview();
    });
  }
if (page === "passport_photo") {
  const other = pressed(["Custom"])[0], presets = pressed(["35x45 mm", "2x2 inch"]);
  const fields = document.createElement("p");
  fields.innerHTML = 'Width <input type="number" value="35" min="10" max="200"> × height <input type="number" value="45" min="10" max="200"> mm';
  const inputs = [...fields.querySelectorAll("input")];
  inputs.forEach((i) => { i.style.cssText = "width:5rem;color:#23232e"; i.addEventListener("input", () => { shape(); preview(); }); });
  const shape = () => { q("#passport-frame").style.aspectRatio = `${inputs[0].value || 35} / ${inputs[1].value || 45}`; };
  other.after(fields); fields.hidden = true;
  other.addEventListener("click", () => { custom = inputs; fields.hidden = false; shape(); preview(); });
  presets.forEach((b) => b.addEventListener("click", () => { custom = undefined; fields.hidden = true; preview(); }));
  all("#pp-zoom,#pp-rotate").forEach((i) => i.addEventListener("input", preview));
  const frame = q("#passport-frame");
  frame.style.touchAction = "none";
  q("#passport-img").draggable = false;
  frame.onpointerdown = (e) => { drag = [e.clientX, e.clientY, dx, dy]; frame.setPointerCapture(e.pointerId); };
  frame.onpointerup = (e) => {
    if (!drag) return;
    const [x, y, a, b] = drag; drag = null;
    dx = a + (e.clientX - x) / frame.clientWidth * 100;
    dy = b + (e.clientY - y) / frame.clientHeight * 100;
    preview();
  };
}
if (page === "signature_tool") {
  const exam = all("main button[aria-pressed]").find((b) => b.textContent.includes("140x60"));
  exam?.addEventListener("click", () => { exam.setAttribute("aria-pressed", String(exam.getAttribute("aria-pressed") !== "true")); preview(); });
  q("#sig-threshold").addEventListener("input", () => {
    const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    for (let t; (t = walk.nextNode());) t.data = t.data.replace(/Threshold: \d+/, `Threshold: ${num("sig-threshold")}`);
    preview();
  });
  const box = q('svg[aria-label^="Cleaned"]').parentElement;
  box.style.cursor = "pointer";
  const original = [...box.childNodes];
  let mode = "Clean a photo", photo;
  box.addEventListener("click", () => { if (mode === "Clean a photo") picker.click(); });
  const pad = Object.assign(document.createElement("canvas"), { width: 840, height: 320 }), pen = pad.getContext("2d");
  pad.style.cssText = "width:100%;background:#fff;touch-action:none";
  const text = Object.assign(document.createElement("input"), { placeholder: "Type your name" });
  text.style.cssText = "width:100%;color:#23232e;padding:8px";
  const wipe = () => { pen.fillStyle = "#fff"; pen.fillRect(0, 0, 840, 320); pen.fillStyle = pen.strokeStyle = "#17123f"; };
  const keep = () => pad.toBlob((blob) => { file = new File([blob], "signature.png", { type: "image/png" }); bitmap = pad; });
  const at = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * 840 / r.width, (e.clientY - r.top) * 320 / r.height]; };
  let down = false;
  pad.onpointerdown = (e) => { if (mode !== "Draw") return; down = true; pad.setPointerCapture(e.pointerId); pen.lineWidth = 6; pen.lineCap = pen.lineJoin = "round"; pen.beginPath(); pen.moveTo(...at(e)); };
  pad.onpointermove = (e) => { if (down) { pen.lineTo(...at(e)); pen.stroke(); } };
  pad.onpointerup = () => { if (down) { down = false; keep(); } };
  text.oninput = () => {
    wipe();
    pen.font = "italic 96px cursive"; pen.textAlign = "center"; pen.textBaseline = "middle";
    pen.fillText(text.value, 420, 160, 800);
    if (text.value.trim()) keep(); else file = undefined;
  };
  const tabs = pressed(["Clean a photo", "Draw", "Type"]);
  tabs.forEach((tab) => tab.addEventListener("click", () => {
    const next = tab.textContent.trim();
    if (next === mode) return;
    const on = tabs.find((t) => t.textContent.trim() === mode);
    [on.className, tab.className] = [tab.className, on.className];
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
    if (mode === "Clean a photo") photo = file;
    mode = next; clearTimeout(timer); latest++; message.textContent = "";
    if (mode === "Clean a photo") {
      file = photo;
      box.replaceChildren(...original);
      return preview();
    }
    file = undefined; text.value = ""; wipe();
    box.replaceChildren(...(mode === "Type" ? [text, pad] : [pad]));
    box.style.flexDirection = "column";
  }));
}
if (page === "print_sheet") {
  all('#copies-count, main input[type="checkbox"]').forEach((i) => i.addEventListener("input", preview));
  const section = q('section[aria-label="Print sheet preview"]');
  section.style.cursor = "pointer";
  section.addEventListener("click", () => { if (!file) picker.click(); });
}
