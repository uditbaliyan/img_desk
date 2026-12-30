// Bulk compress: many files, one target size, one ZIP.
const $ = (id) => document.getElementById(id), all = (s) => [...document.querySelectorAll(s)];
const primary = document.querySelector('[data-component-id="button-primary"]');
const list = document.querySelector('section[aria-label="Selected images"] ul');
const template = list.querySelector("li").cloneNode(true);
const picker = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", multiple: true, hidden: true });
const message = Object.assign(document.createElement("p"), { role: "status" });
document.body.append(picker);
primary.after(message);
let items = [], unit = "KB", busy = false;
list.replaceChildren();

const worker = () => new Worker(new URL("worker.js", import.meta.url), { type: "module" });
let engine;
const call = (job) => new Promise((ok, fail) => {
  engine ??= worker();
  engine.onmessage = ({ data: m }) => (m.ok ? ok(m.value) : fail(new Error(m.error)));
  engine.onerror = () => { engine = null; fail(new Error("The image engine stopped. Check your connection and try again.")); };
  engine.postMessage(job);
});
const size = (n) => (n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

// Swap the mockup's counts and totals for the real ones.
let count = "8", total = "14.8 MB";
function summary() {
  const n = String(items.length), t = size(items.reduce((s, i) => s + i.file.size, 0));
  const walk = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
  for (let node; (node = walk.nextNode());)
    node.data = node.data.replace(new RegExp(`\\b${count} image`, "g"), `${n} image`).replaceAll(total, t).replace(/Est\. output ~\d+ KB/, "");
  count = n; total = t;
}
function add(files) {
  if (busy) return;
  for (const file of files) {
    if (!file.type.startsWith("image/")) continue;
    const li = template.cloneNode(true), [name, meta] = li.querySelectorAll("p");
    const badge = [...li.querySelectorAll("span")].find((s) => /^\s*(Under|Closest)/.test(s.textContent));
    const item = { file, li, meta, badge };
    li.querySelector("img").src = URL.createObjectURL(file);
    name.textContent = file.name; meta.textContent = size(file.size); badge.textContent = "Ready";
    const remove = li.querySelector("button");
    remove.setAttribute("aria-label", `Remove ${file.name}`);
    remove.onclick = () => { if (busy) return; items = items.filter((i) => i !== item); li.remove(); summary(); };
    items.push(item); list.append(li);
  }
  summary();
}
function save(bytes, name) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([bytes])), download: name, textContent: `Download ${name}` });
  a.style.textDecoration = "underline";
  message.replaceChildren(a);
  a.click();
}
primary.onclick = async () => {
  if (!items.length) return picker.click();
  busy = primary.disabled = true;
  const options = { target_kb: $("bulk-target-input").value * (unit === "MB" ? 1024 : 1), format: $("bulk-format").value,
    scale: document.querySelector('main input[type="checkbox"]').checked };
  const done = [];
  for (const [i, item] of items.entries()) {
    message.textContent = `Compressing ${i + 1} of ${items.length}…`;
    try {
      const [out, ext] = await call({ type: "run", tool: "compress", data: new Uint8Array(await item.file.arrayBuffer()), options });
      done.push([`${item.file.name.replace(/\.[^.]+$/, "")}.${ext}`, out]);
      item.meta.textContent = `${size(item.file.size)} → ${size(out.length)}`;
      item.badge.textContent = out.length <= options.target_kb * 1024 ? "Under target" : `Closest ${size(out.length)}`;
    } catch (e) { item.meta.textContent = e.message; item.badge.textContent = "Failed"; }
  }
  try {
    if (done.length) save(await call({ type: "zip", files: done }), "compressed.zip");
    else message.textContent = "No image could be compressed.";
  } catch (e) { message.textContent = e.message; }
  busy = primary.disabled = false;
};
picker.onchange = () => { add(picker.files); picker.value = ""; };
addEventListener("paste", (e) => add(e.clipboardData.files));
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); add(e.dataTransfer.files); });
all("main button").filter((b) => /^\s*add\b/.test(b.textContent)).forEach((b) => { b.onclick = () => picker.click(); });

// Unit switch and size presets.
const units = all('[aria-label="Size unit"] button'), presets = all("main button").filter((b) => /^\s*\d+ KB\s*$/.test(b.textContent));
for (const group of [units, presets])
  for (const b of group) b.addEventListener("click", () => {
    const on = group.find((o) => o.getAttribute("aria-pressed") === "true") ?? group.find((o) => o.className !== group.at(-1).className);
    if (on && on !== b) [on.className, b.className] = [b.className, on.className];
    group.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    if (group === units) unit = b.textContent.trim();
    else { $("bulk-target-input").value = parseInt(b.textContent, 10); units[0].click(); }
  });
summary();
