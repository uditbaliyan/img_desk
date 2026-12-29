let worker, pending;
function call(msg) {
  if (!worker) {
    worker = new Worker(new URL("worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => data.ok ? pending.resolve(data.value) : pending.reject(new Error(data.error));
    worker.onerror = () => { pending.reject(new Error("The image engine stopped. Check your connection and try again.")); stop(); };
  }
  return new Promise((resolve, reject) => { pending = { resolve, reject }; worker.postMessage(msg); });
}
function stop() { worker?.terminate(); worker = null; }
const size = (n) => n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const views = [...document.querySelectorAll(".view")];
const api = {};

for (const view of views) {
  const $ = (s) => view.querySelector(s);
  const id = view.dataset.tool;
  const opt = (n) => $(`#${id}-${n}`);
  const picker = $("input[type=file]");
  let files = [], results = [], urls = [], busy = false, job = 0, first;

  const clear = () => { urls.forEach(URL.revokeObjectURL); urls = []; results = []; $(".results").replaceChildren(); $(".zip").hidden = true; };
  const say = (t) => { $(".status").textContent = t; };
  const setBusy = (b) => { busy = b; $(".run").disabled = $(".zip").disabled = picker.disabled = b; $(".cancel").hidden = $("progress").hidden = !b; };
  const link = (blob, name) => { const u = URL.createObjectURL(blob); urls.push(u); return el("a", { href: u, download: name, textContent: `Download ${name}` }); };

  async function add(list) {
    if (busy || !list.length) return;
    clear(); say("");
    files = [...list].slice(0, picker.multiple ? undefined : 1);
    first = null;
    $(".inputs").replaceChildren();
    for (const f of files) {
      let dims = "dimensions shown after processing";
      try {
        const b = await createImageBitmap(f);
        dims = `${b.width} × ${b.height} px`;
        first ??= { w: b.width, h: b.height };
        if (b.width * b.height > 40e6) say("Large image: processing may run out of memory, especially on phones.");
        b.close();
      } catch {}
      $(".inputs").append(el("li", { textContent: `${f.name}, ${dims}, ${size(f.size)}` }));
    }
  }
  api[id] = add;
  picker.onchange = () => add(picker.files);
  $(".drop").ondragover = (e) => e.preventDefault();
  $(".drop").ondrop = (e) => { e.preventDefault(); add(e.dataTransfer.files); };

  // With the ratio locked, show the matching side for the first image.
  for (const [a, b] of [["width", "height"], ["height", "width"]]) {
    opt(a)?.addEventListener("input", () => {
      if (!opt("lock").checked) return;
      // For several files only the typed side counts, so each keeps its own ratio.
      const v = +opt(a).value;
      opt(b).value = v && first && files.length === 1
        ? Math.max(1, Math.round(a === "width" ? v * first.h / first.w : v * first.w / first.h)) : "";
    });
  }

  $(".run").onclick = async () => {
    if (!files.length) return say("Pick an image first.");
    clear(); setBusy(true);
    const mine = ++job;
    const options = {};
    view.querySelectorAll("fieldset [name]").forEach((i) => { options[i.name] = i.type === "checkbox" ? i.checked : i.value; });
    say(worker ? "Working…" : "Loading the image engine (first time only, roughly 10 MB)…");
    let failed = 0;
    for (const [n, f] of files.entries()) {
      try {
        const data = new Uint8Array(await f.arrayBuffer());
        const [out, ext, w, h] = await call({ type: "run", tool: id, data, options });
        if (mine !== job) return;
        const name = `${f.name.replace(/\.[^.]+$/, "")}-${w}x${h}.${ext}`;
        const file = new File([out], name, { type: `image/${ext === "jpg" ? "jpeg" : ext}` });
        results.push(file);
        const a = link(file, name);
        const next = el("select", { ariaLabel: `Continue with, for ${name}` }, el("option", { value: "", textContent: "Continue with…" }),
          ...views.map((v) => el("option", { value: v.dataset.tool, textContent: v.querySelector("h2").textContent })));
        next.onchange = () => { const t = next.value; if (!t) return; location.hash = t; api[t]([file]); };
        $(".results").append(el("li", {}, el("img", { src: a.href, alt: "", width: 80 }),
          ` ${name}, ${w} × ${h} px, ${size(f.size)} → ${size(file.size)} `, a, " ", next));
      } catch (e) {
        if (mine !== job) return;
        failed++;
        $(".results").append(el("li", { textContent: `${f.name}: ${e.message}` }));
      }
      say(`Processed ${n + 1} of ${files.length}`);
    }
    setBusy(false);
    $(".zip").hidden = results.length < 2;
    say(failed ? `${results.length} done, ${failed} failed.` : "Done.");
  };

  $(".zip").onclick = async () => {
    setBusy(true);
    const mine = ++job;
    try {
      const entries = await Promise.all(results.map(async (f) => [f.name, new Uint8Array(await f.arrayBuffer())]));
      const bytes = await call({ type: "zip", files: entries });
      if (mine !== job) return;
      const a = link(new Blob([bytes], { type: "application/zip" }), "image-desk.zip");
      a.click();
    } catch (e) { if (mine === job) say(e.message); }
    if (mine === job) setBusy(false);
  };
  $(".cancel").onclick = () => { job++; stop(); setBusy(false); say("Cancelled."); };
  $(".reset").onclick = () => {
    if (busy) $(".cancel").click();
    clear(); files = []; first = null; picker.value = ""; $(".inputs").replaceChildren(); say("");
    view.querySelectorAll("fieldset [name]").forEach((i) => { i.value = i.defaultValue ?? i.value; if (i.type === "checkbox") i.checked = i.defaultChecked; if (i.tagName === "SELECT") i.selectedIndex = 0; });
  };
}

const current = () => views.find((v) => v.dataset.tool === location.hash.slice(1)) ?? views[0];
const route = () => views.forEach((v) => { v.hidden = v !== current(); });
addEventListener("hashchange", route);
addEventListener("paste", (e) => { const f = [...e.clipboardData.files]; if (f.length) api[current().dataset.tool](f); });
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => e.preventDefault());
route();
