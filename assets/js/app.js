import * as jsops from "./jsops.js";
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
const views = [...document.querySelectorAll(".view[data-tool]")];
const pages = [...document.querySelectorAll(".view")];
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
    view.dispatchEvent(new CustomEvent("picked", { detail: files[0] }));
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

  $(".run").onclick = async () => {
    if (!files.length) return say("Pick an image first.");
    clear(); setBusy(true);
    const mine = ++job;
    const options = {};
    view.querySelectorAll("fieldset [name]").forEach((i) => { options[i.name] = i.type === "checkbox" ? i.checked : i.value; });
    say(worker || "js" in view.dataset ? "Working…" : "Loading the image engine (first time only, roughly 10 MB)…");
    let failed = 0;
    const combine = "combine" in view.dataset;
    const jobs = combine ? [files[0]] : files;
    const logo = view.querySelector("fieldset input[type=file]")?.files[0];
    for (const [n, f] of jobs.entries()) {
      try {
        const read = async (x) => new Uint8Array(await x.arrayBuffer());
        const data = combine ? await Promise.all(files.map(read)) : logo ? [await read(f), await read(logo)] : await read(f);
        const outs = "js" in view.dataset ? await jsops[id](f, options, (t) => { if (mine === job) say(t); })
          : [await call({ type: "run", tool: id, data, options })];
        if (mine !== job) return;
        for (const [out, ext, w, h, part] of outs) {
        const name = `${combine ? id : f.name.replace(/\.[^.]+$/, "")}-${part ?? (w ? `${w}x${h}` : ext === "pdf" ? "pages" : ext === "txt" ? "text" : "min")}.${ext}`;
        const file = new File([out], name, { type: ext === "txt" ? "text/plain" : ext === "pdf" ? "application/pdf" : `image/${{ jpg: "jpeg", svg: "svg+xml" }[ext] ?? ext}` });
        results.push(file);
        const a = link(file, name);
        const next = el("select", { ariaLabel: `Continue with, for ${name}` }, el("option", { value: "", textContent: "Continue with…" }),
          ...views.map((v) => el("option", { value: v.dataset.tool, textContent: v.querySelector("h2").textContent })));
        next.onchange = () => { const t = next.value; if (!t) return; location.hash = t; api[t]([file]); };
        $(".results").append(el("li", {}, ext === "pdf" ? "PDF:" : ext === "txt" ? el("pre", { textContent: await out.text(), style: "white-space:pre-wrap" }) : el("img", { src: a.href, alt: "", width: 80 }),
          ` ${name}, ${w ? `${w} × ${h} px, ` : ""}${size(combine ? files.reduce((s, x) => s + x.size, 0) : f.size)} → ${size(file.size)} `, a, " ", ext === "txt" ? "" : next));
        }
      } catch (e) {
        if (mine !== job) return;
        failed++;
        $(".results").append(el("li", { textContent: `${f.name}: ${e.message}` }));
      }
      say(`Processed ${n + 1} of ${jobs.length}`);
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
  $(".cancel").onclick = () => { job++; stop(); jsops.stopJs(); setBusy(false); say("Cancelled."); };
  $(".reset").onclick = () => {
    if (busy) $(".cancel").click();
    clear(); files = []; first = null; view.dispatchEvent(new CustomEvent("picked", { detail: null })); picker.value = ""; $(".inputs").replaceChildren(); say("");
    view.querySelectorAll("fieldset [name]").forEach((i) => { i.value = i.defaultValue ?? i.value; if (i.type === "checkbox") i.checked = i.defaultChecked; if (i.tagName === "SELECT") i.selectedIndex = 0; });
  };
}

const current = () => pages.find((v) => v.id === `view-${location.hash.slice(1)}`) ?? pages[0];
const route = () => pages.forEach((v) => { v.hidden = v !== current(); });
addEventListener("hashchange", route);
addEventListener("send", ({ detail }) => { location.hash = detail.tool; api[detail.tool](detail.files ?? [detail.file]); });
addEventListener("paste", (e) => { const f = [...e.clipboardData.files]; if (f.length) api[current().dataset.tool]?.(f); });
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => e.preventDefault());
route();

// Unit converters (1 MB = 1024 KB)
const unit = (n) => document.getElementById(`unit-${n}`);
const show = (v) => (Number.isFinite(v) ? +v.toFixed(4) : "");
const link2 = (a, b, to, back) => {
  unit(a).oninput = () => { unit(b).value = unit(a).value === "" ? "" : show(to(+unit(a).value)); };
  unit(b).oninput = () => { unit(a).value = unit(b).value === "" ? "" : show(back(+unit(b).value)); };
};
const dpi = () => +unit("dpi").value || 300;
link2("kb", "mb", (v) => v / 1024, (v) => v * 1024);
link2("px", "cm", (v) => v / dpi() * 2.54, (v) => v / 2.54 * dpi());
link2("px2", "in", (v) => v / dpi(), (v) => v * dpi());
unit("dpi").oninput = () => { unit("px").oninput(); unit("px2").oninput(); };
