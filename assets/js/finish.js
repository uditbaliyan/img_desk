// Photo editor and requirement checker.
const $ = (id) => document.getElementById(id), all = (s) => [...document.querySelectorAll(s)];
const buttons = all("main button"), named = (t) => buttons.find((b) => b.textContent.includes(t) || b.getAttribute("aria-label") === t);
const img = document.querySelector("main img"), primary = buttons.at(-1);
const picker = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", hidden: true });
const message = Object.assign(document.createElement("p"), { role: "status" });
document.body.append(picker);
primary.after(message);
const say = (t) => { message.textContent = t; };
let file, worker, queue = Promise.resolve();
const run = (tool, source, options) => (queue = queue.catch(() => {}).then(async () => {
  const data = new Uint8Array(await source.arrayBuffer());
  worker ??= new Worker(new URL("worker.js", import.meta.url), { type: "module" });
  return new Promise((ok, fail) => {
    worker.onmessage = ({ data: m }) => (m.ok ? ok(m.value) : fail(new Error(m.error)));
    worker.onerror = () => { worker = null; fail(new Error("The image engine stopped. Check your connection and try again.")); };
    worker.postMessage({ type: "run", tool, data, options });
  });
}));
const save = (blob, name) => {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name, textContent: `Download ${name}` });
  a.style.textDecoration = "underline";
  message.replaceChildren(a);
  a.click();
};
let open;
picker.onchange = () => open(picker.files[0]);
addEventListener("paste", (e) => open(e.clipboardData.files[0]));
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); });
img.style.cursor = "pointer";
img.addEventListener("click", () => picker.click());

if (location.pathname.includes("photo_editor")) {
  const start = { b: 0, c: 0, f: 0 }, filters = ["none", "grayscale", "sepia", "invert"];
  let state = { ...start }, past = [], future = [], timer, latest = 0;
  const options = () => ({ brightness: 100 + state.b, contrast: 100 + state.c, filter: filters[state.f] });
  const show = () => {
    $("ed-bright").value = state.b; $("ed-contrast").value = state.c;
    if (!file) return say("Click the picture to choose a photo.");
    clearTimeout(timer);
    const id = ++latest;
    timer = setTimeout(async () => {
      try {
        const [out] = await run("adjust", file, options());
        if (id !== latest) return;
        img.src = URL.createObjectURL(new Blob([out]));
        say(`Filter: ${filters[state.f]}`);
      } catch (e) { say(e.message); }
    }, 250);
  };
  const change = (next) => { past.push(state); future = []; state = { ...state, ...next }; show(); };
  open = (f) => { if (!f) return; file = f; state = { ...start }; past = []; future = []; img.src = URL.createObjectURL(f); img.style.objectFit = "contain"; show(); };
  $("ed-bright").addEventListener("change", (e) => change({ b: +e.target.value }));
  $("ed-contrast").addEventListener("change", (e) => change({ c: +e.target.value }));
  named("Undo").onclick = () => { if (past.length) { future.push(state); state = past.pop(); show(); } };
  named("Redo").onclick = () => { if (future.length) { past.push(state); state = future.pop(); show(); } };
  named("Reset").onclick = () => change(start);
  named("Filters").onclick = () => change({ f: (state.f + 1) % filters.length });
  named("Crop").onclick = () => { location.href = "crop_image.html"; };
  named("Text").onclick = () => { location.href = "../app.html#text"; };
  named("Frame").onclick = () => { location.href = "../app.html#border"; };
  for (const name of ["Shapes", "Stickers"]) named(name).onclick = () => say(`${name} are not available yet.`);
  primary.onclick = async () => {
    if (!file) return picker.click();
    try {
      let [out, ext] = await run("adjust", file, options());
      [out, ext] = await run("compress", new Blob([out]), { format: $("ed-format").value, quality: $("ed-quality").value });
      save(new Blob([out]), `edited.${ext}`);
    } catch (e) { say(e.message); }
  };
} else {
  const rows = all('aside[aria-label="Requirement checks"] li').slice(0, 4);
  const passRow = rows[0].cloneNode(true), failRow = rows[2].cloneNode(true);
  const texts = (el) => {
    const found = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) if (n.data.trim()) found.push(n);
    return found;
  };
  const leaf = (pattern) => texts(document.querySelector("main")).find((n) => pattern.test(n.data));
  const header = leaf(/413 × 531/), note = leaf(/over the 50 KB/), fix = named("Compress to");
  async function check() {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return say("Cannot read this image. Try a JPG or PNG.");
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    const kb = file.size / 1024, jpg = head[0] === 0xff && head[1] === 0xd8, type = jpg ? "JPG" : (file.type.split("/")[1] || "unknown").toUpperCase();
    const results = [["Width", `${bitmap.width} px (req 413 px)`, bitmap.width === 413], ["Height", `${bitmap.height} px (req 531 px)`, bitmap.height === 531],
      ["KB range", `${kb.toFixed(1)} KB (req 10–50 KB)`, kb >= 10 && kb <= 50], ["Format", `${type} (req JPG or JPEG)`, jpg]];
    results.forEach(([label, value, ok], i) => {
      const row = (ok ? passRow : failRow).cloneNode(true), t = texts(row);
      t[0].data = label;
      t[1].data = value;
      rows[i].replaceWith(row);
      rows[i] = row;
    });
    header.data = `${bitmap.width} × ${bitmap.height} px · ${kb.toFixed(1)} KB · ${type}`;
    const failed = results.filter((r) => !r[2]).map((r) => r[0].toLowerCase());
    note.data = failed.length ? `Not passing: ${failed.join(", ")}.` : "All checks pass.";
    if (fix) fix.hidden = kb >= 10 && kb <= 50 && jpg;
    say(results[0][2] && results[1][2] ? "" : "For the right pixel size, make the photo with the passport photo tool.");
  }
  open = (f) => { if (!f) return; file = f; img.src = URL.createObjectURL(f); img.style.objectFit = "contain"; check(); };
  if (fix) fix.onclick = async () => {
    if (!file) return picker.click();
    try {
      const [out] = await run("compress", file, { format: "jpg", target_kb: 50, min_kb: 10, scale: false });
      file = new File([out], "photo.jpg", { type: "image/jpeg" });
      img.src = URL.createObjectURL(file);
      await check();
    } catch (e) { say(e.message); }
  };
  primary.onclick = () => (file ? save(file, file.name) : picker.click());
  say("Click the photo to check your own file.");
}
