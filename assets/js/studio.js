// Meme maker and collage maker.
const $ = (id) => document.getElementById(id), all = (s) => [...document.querySelectorAll(s)];
const buttons = all("main button"), primary = buttons.at(-1), meme = location.pathname.includes("meme");
const picker = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", multiple: !meme, hidden: true });
const message = Object.assign(document.createElement("p"), { role: "status" });
document.body.append(picker);
primary.after(message);
const say = (t) => { message.textContent = t; };
const save = (blob, name) => {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name, textContent: `Download ${name}` });
  a.style.textDecoration = "underline";
  message.replaceChildren(a);
  a.click();
};
let add;
picker.onchange = () => { add([...picker.files]); picker.value = ""; };
addEventListener("paste", (e) => add([...e.clipboardData.files]));
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); add([...e.dataTransfer.files]); });

if (meme) {
  const preview = document.querySelector('section[aria-label="Meme canvas"] img');
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  canvas.style.cssText = "max-width:100%;max-height:70vh;margin:auto";
  let image, lower, two = false;
  const draw = () => {
    if (!image) return;
    const second = lower ?? image, split = image.naturalHeight;
    canvas.width = image.naturalWidth;
    canvas.height = split + (two ? Math.round(second.naturalHeight * canvas.width / second.naturalWidth) : 0);
    ctx.drawImage(image, 0, 0);
    if (two) ctx.drawImage(second, 0, split, canvas.width, canvas.height - split);
    const size = $("meme-size").value * canvas.width / 600, outline = { thick: 0.2, thin: 0.08, none: 0 }[$("meme-outline").value];
    Object.assign(ctx, { font: `bold ${size}px Impact, "Arial Black", sans-serif`, textAlign: "center", lineJoin: "round",
      lineWidth: size * outline, fillStyle: $("meme-color").value, strokeStyle: $("meme-color").value === "black" ? "white" : "black" });
    for (const [id, y, baseline] of [["meme-top", two ? split - size * 0.3 : size * 0.3, two ? "bottom" : "top"], ["meme-bottom", canvas.height - size * 0.3, "bottom"]]) {
      ctx.textBaseline = baseline;
      if (outline) ctx.strokeText($(id).value, canvas.width / 2, y, canvas.width * 0.96);
      ctx.fillText($(id).value, canvas.width / 2, y, canvas.width * 0.96);
    }
  };
  const use = (src) => {
    const next = new Image();
    next.onload = () => {
      if (two && image) lower = next; else image = next;
      if (!canvas.isConnected) {
        while (preview.nextElementSibling) preview.nextElementSibling.remove();
        preview.replaceWith(canvas);
      }
      draw(); say("");
    };
    next.onerror = () => say("Cannot read this image. Try a JPG or PNG.");
    next.src = src;
  };
  add = ([f]) => f && use(URL.createObjectURL(f));
  for (const b of buttons.slice(0, -1)) {
    const img = b.querySelector("img");
    if (img) b.onclick = () => use(img.src);
    else if (b.textContent.includes("2-panel")) b.onclick = () => {
      two = !two; lower = undefined; draw();
      say(two ? "2-panel on: the next photo or template you pick goes in the bottom panel. Click 2-panel again to turn it off." : "");
    };
    else b.onclick = () => picker.click();
  }
  for (const id of ["meme-top", "meme-bottom", "meme-size", "meme-color", "meme-outline"]) $(id).addEventListener("input", draw);
  primary.onclick = () => (image ? canvas.toBlob((blob) => save(blob, "meme.png")) : picker.click());
  use(preview.src);
} else {
  const section = document.querySelector('section[aria-label="Collage canvas"]');
  const result = Object.assign(document.createElement("img"), { alt: "Collage preview" });
  result.style.cssText = "max-width:100%;max-height:70vh;margin:auto";
  const layouts = buttons.filter((b) => b.hasAttribute("aria-pressed"));
  let photos = [], layout = "2 by 2 grid", worker, queue = Promise.resolve(), timer;
  const run = () => (queue = queue.catch(() => {}).then(async () => {
    const data = await Promise.all(photos.map(async (f) => new Uint8Array(await f.arrayBuffer())));
    const [width, height] = $("col-size").value.split("x").map(Number);
    const options = { layout, width, height, gap: +$("col-gap").value, border: +$("col-border").value, radius: +$("col-radius").value,
      color: { white: "#ffffff", soft: "#ececf3", dark: "#1c1c25" }[$("col-bg").value] };
    worker ??= new Worker(new URL("worker.js", import.meta.url), { type: "module" });
    return new Promise((ok, fail) => {
      worker.onmessage = ({ data: m }) => (m.ok ? ok(new Blob([m.value[0]], { type: "image/jpeg" })) : fail(new Error(m.error)));
      worker.onerror = () => { worker = null; fail(new Error("The image engine stopped. Check your connection and try again.")); };
      worker.postMessage({ type: "run", tool: "collage", data, options });
    });
  }));
  const refresh = () => {
    if (!photos.length) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      say("Building the collage…");
      try {
        const blob = await run();
        result.src = URL.createObjectURL(blob);
        if (!result.isConnected) section.replaceChildren(result);
        say(`${photos.length} photo(s) added. Click the collage to add more.`);
      } catch (e) { say(e.message); }
    }, 250);
  };
  add = (files) => { photos.push(...files.filter((f) => f.type.startsWith("image/"))); refresh(); };
  section.addEventListener("click", () => picker.click());
  for (const b of layouts) b.addEventListener("click", () => {
    const on = layouts.find((o) => o.getAttribute("aria-pressed") === "true");
    if (on !== b) [on.className, b.className] = [b.className, on.className];
    layouts.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    layout = b.getAttribute("aria-label");
    refresh();
  });
  for (const id of ["col-gap", "col-border", "col-radius", "col-bg", "col-size"]) $(id).addEventListener("input", refresh);
  primary.onclick = async () => {
    if (!photos.length) return picker.click();
    try { save(await run(), "collage.jpg"); } catch (e) { say(e.message); }
  };
}
