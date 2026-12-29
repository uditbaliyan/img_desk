// Drag a box on the first image; the number fields stay the source of truth.
for (const view of document.querySelectorAll('[data-tool="crop"], [data-tool="blur_area"]')) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "max-width:100%;touch-action:none;cursor:crosshair";
  canvas.hidden = true;
  view.querySelector("fieldset").before(canvas);
  const ctx = canvas.getContext("2d");
  const field = (n) => view.querySelector(`[name="${n}"]`);
  let image, start, job = 0;

  function draw() {
    if (!image) return;
    ctx.drawImage(image, 0, 0);
    const [x, y, w, h] = ["x", "y", "width", "height"].map((n) => +field(n).value);
    if (!(w && h)) return;
    ctx.lineWidth = Math.max(2, canvas.width / 200);
    for (const [color, dash] of [["white", 0], ["black", ctx.lineWidth * 3]]) {
      ctx.strokeStyle = color;
      ctx.setLineDash(dash ? [dash, dash] : []);
      ctx.strokeRect(x, y, w, h);
    }
  }
  view.addEventListener("picked", async ({ detail }) => {
    const mine = ++job;
    image?.close();
    image = null; canvas.hidden = true;
    const next = detail && await createImageBitmap(detail).catch(() => null);
    if (mine !== job || !next) return;
    image = next; canvas.width = image.width; canvas.height = image.height; canvas.hidden = false;
    draw();
  });
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    const at = (v, max) => Math.round(Math.min(max, Math.max(0, v * max)));
    return [at((e.clientX - r.left) / r.width, canvas.width), at((e.clientY - r.top) / r.height, canvas.height)];
  };
  canvas.onpointerdown = (e) => { start = point(e); canvas.setPointerCapture(e.pointerId); };
  canvas.onpointerup = canvas.onpointercancel = () => { start = null; };
  canvas.onpointermove = (e) => {
    if (!start) return;
    const [x, y] = point(e);
    field("x").value = Math.min(x, start[0]); field("y").value = Math.min(y, start[1]);
    field("width").value = Math.abs(x - start[0]); field("height").value = Math.abs(y - start[1]);
    if (field("ratio")) field("ratio").value = "free";
    draw();
  };
  view.addEventListener("input", draw);
}
