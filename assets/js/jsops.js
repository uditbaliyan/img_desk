// Tools that need a JS library. Each returns [[blob, ext, width, height, suffix], ...].
const CDN = "https://cdn.jsdelivr.net/npm/";
const PDF = CDN + "pdfjs-dist@4.10.38/build/";
let ocrWorker;
export function stopJs() { ocrWorker?.then((w) => w.terminate()).catch(() => {}); ocrWorker = null; }

async function shot(canvas, format) {
  const blob = await new Promise((done) => canvas.toBlob(done, `image/${format === "jpg" ? "jpeg" : "png"}`, 0.92));
  if (!blob) throw new Error("The result is too large. Lower the DPI or width.");
  return [blob, format, canvas.width, canvas.height];
}
function blank(w, h, format) {
  if (!(w >= 1 && h >= 1) || w * h > 40e6) throw new Error("Output must be 1 to 40 megapixels. Change the DPI or width.");
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  if (format === "jpg") { const x = c.getContext("2d"); x.fillStyle = "white"; x.fillRect(0, 0, w, h); }
  return c;
}

export async function pdf_images(file, o, say) {
  say("Loading the PDF engine (first time only)…");
  const lib = await import(PDF + "pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = PDF + "pdf.worker.min.mjs";
  const task = lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false });
  try {
    const doc = await task.promise, out = [];
    for (let n = 1; n <= doc.numPages; n++) {
      say(`Page ${n} of ${doc.numPages}`);
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: (+o.dpi || 150) / 72 });
      const c = blank(Math.round(viewport.width), Math.round(viewport.height), o.to);
      await page.render({ canvasContext: c.getContext("2d"), viewport }).promise;
      out.push([...(await shot(c, o.to)), `page${n}`]);
    }
    return out;
  } finally { await task.destroy(); }
}

export async function svg_image(file, o) {
  const url = URL.createObjectURL(new Blob([await file.arrayBuffer()], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error("Cannot read this SVG."); });
    const w = Math.round(+o.width || img.naturalWidth || 1024);
    const h = Math.round(w * (img.naturalHeight / img.naturalWidth || 1));
    const c = blank(w, h, o.to);
    c.getContext("2d").drawImage(img, 0, 0, w, h);
    return [await shot(c, o.to)];
  } finally { URL.revokeObjectURL(url); }
}

export async function ocr(file, o, say) {
  say("Loading OCR and language data (first time only, several MB)…");
  const lang = { English: "eng", Hindi: "hin", "English + Hindi": "eng+hin" }[o.language];
  const { default: T } = await import(CDN + "tesseract.js@5.1.1/dist/tesseract.esm.min.js");
  stopJs();
  ocrWorker = T.createWorker(lang, 1, {
    workerPath: CDN + "tesseract.js@5.1.1/dist/worker.min.js",
    logger: (m) => say(`${m.status} ${Math.round(m.progress * 100)}%`),
  });
  const { data } = await (await ocrWorker).recognize(file);
  stopJs();
  if (!data.text.trim()) throw new Error("No text found. Try a sharper image.");
  return [[new Blob([data.text], { type: "text/plain" }), "txt", 0, 0]];
}

export async function heic(file, o, say) {
  say("Loading the HEIC decoder (first time only, a few MB)…");
  const { heicTo } = await import(CDN + "heic-to@1.1.14/dist/heic-to.js");
  const bitmap = await heicTo({ blob: file, type: "bitmap" }).catch(() => { throw new Error("Cannot read this HEIC file."); });
  const c = blank(bitmap.width, bitmap.height, o.to);
  c.getContext("2d").drawImage(bitmap, 0, 0);
  bitmap.close();
  return [await shot(c, o.to)];
}
