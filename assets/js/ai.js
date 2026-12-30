// Runs the existing bg.js and faces.js behind the designed pages: their controls stay hidden and are driven from the design.
const bg = location.pathname.includes("remove_background");
const [viewId, script, canvasId, inputId, statusId] = bg
  ? ["view-background", "bg.js", "bg-canvas", "bg-files", "bg-status"]
  : ["view-faces", "faces.js", "face-canvas", "face-file", "face-status"];
const app = new DOMParser().parseFromString(await (await fetch(new URL("../../app.html", import.meta.url))).text(), "text/html");
const view = document.body.appendChild(document.adoptNode(app.getElementById(viewId)));
await import(`./${script}`);
view.hidden = false;
view.style.display = "none";

const $ = (id) => document.getElementById(id), buttons = [...document.querySelectorAll("main button")];
const named = (text) => buttons.find((b) => b.textContent.includes(text) || b.getAttribute("aria-label") === text);
const primary = buttons.at(-1), img = document.querySelector("main img"), canvas = $(canvasId), status = $(statusId);
const picker = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", hidden: true });
document.body.append(picker);
primary.after(status);
const say = (text) => { status.textContent = text; };
const shown = () => document.querySelector("main").contains(canvas);

function open(file) {
  if (!file) return;
  const files = new DataTransfer();
  files.items.add(file);
  $(inputId).files = files.files;
  $(inputId).dispatchEvent(new Event("change"));
  if (!shown()) {
    // the mockup's sample picture and overlays give way to the live canvas
    while (img.nextElementSibling) img.nextElementSibling.remove();
    canvas.style.cssText = "max-width:100%;max-height:100%;margin:auto;touch-action:none";
    img.replaceWith(canvas);
  }
}
picker.onchange = () => open(picker.files[0]);
addEventListener("paste", (e) => open(e.clipboardData.files[0]));
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); });
img.style.cursor = "pointer";
img.parentElement.addEventListener("click", () => { if (!shown()) picker.click(); });
buttons.filter((b) => b.textContent.includes("add_photo_alternate")).forEach((b) => { b.onclick = () => picker.click(); });
primary.onclick = () => (shown() ? $(bg ? "bg-save" : "face-save").click() : picker.click());

// Move the selected style between the buttons of one group.
function group(list, chosen) {
  for (const b of list) b.addEventListener("click", () => {
    const on = list.find((o) => o.getAttribute("aria-pressed") === "true");
    if (on !== b) [on.className, b.className] = [b.className, on.className];
    list.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    chosen(b);
  });
}
const set = (id, value, type = "change") => { $(id).value = value; $(id).dispatchEvent(new Event(type)); };
if (bg) {
  $("bg-fill").add(new Option("image"));
  const backdrop = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
  backdrop.onchange = async () => {
    const next = await createImageBitmap(backdrop.files[0]).catch(() => null);
    if (!next) return say("Cannot read that background image.");
    canvas.backdrop = next;
    set("bg-fill", "image");
  };
  const fills = ["Transparent", "White", "Indigo", "Image"].map(named);
  group(fills, (b) => {
    const i = fills.indexOf(b);
    if (i === 3) return backdrop.click();
    $("bg-color").value = "#4b3fd1";
    set("bg-fill", ["transparent", "white", "custom"][i]);
  });
  const erase = named("ink_eraser"), restore = named("brush");
  group([erase, restore], (b) => { $("bg-brush").value = b === erase ? "erase" : "restore"; });
  // bg.js picks its own brush size after each photo, so apply the slider when painting starts
  canvas.addEventListener("pointerdown", () => { $("bg-size").value = $("brush-size").value * canvas.width / canvas.clientWidth; }, true);
} else {
  const row = document.querySelector('main input[type="checkbox"]').closest("label");
  row.replaceWith($("face-list"));
  named("add_box").onclick = () => say(shown() ? "Drag on the photo to add a box." : "Choose a photo first.");
  const redraw = () => $("face-list").querySelector("input")?.dispatchEvent(new Event("change"));
  const strength = () => { canvas.dataset.cells = Math.round(24 - $("blur-strength").value * 0.2); redraw(); };
  $("blur-strength").addEventListener("input", strength);
  const styles = [named("Gaussian blur"), named("Pixelate")];
  canvas.dataset.smooth = "1";
  group(styles, (b) => { canvas.dataset.smooth = b === styles[0] ? "1" : ""; redraw(); });
  strength();
}
