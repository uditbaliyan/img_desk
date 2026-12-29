// Text to handwriting on A4 pages at 150 DPI. Font: Kalam (OFL), Latin and Devanagari.
const $ = (id) => document.getElementById(`hw-${id}`);
const W = 1240, H = 1754, M = 100;
let pages = [];
const font = document.head.appendChild(Object.assign(document.createElement("link"), { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Kalam&display=swap" }));

$("run").onclick = async () => {
  const text = $("text").value;
  if (!text.trim()) return void ($("status").textContent = "Type some text first.");
  const size = Math.min(100, Math.max(16, +$("size").value || 42)), step = Math.round(size * 1.6);
  const spec = `${size}px Kalam, cursive`;
  await document.fonts.load(spec, text).catch(() => {});
  const probe = document.createElement("canvas").getContext("2d");
  probe.font = spec;
  const lines = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (let word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (probe.measureText(next).width <= W - 2 * M) { line = next; continue; }
      if (line) lines.push(line);
      while (probe.measureText(word).width > W - 2 * M) {
        const chars = [...word];
        let n = chars.length;
        while (n > 1 && probe.measureText(chars.slice(0, n).join("")).width > W - 2 * M) n--;
        lines.push(chars.slice(0, n).join("")); word = chars.slice(n).join("");
      }
      line = word;
    }
    lines.push(line);
  }
  const per = Math.floor((H - 2 * M) / step);
  if (lines.length > per * 20) return void ($("status").textContent = "Too long: limit is 20 pages.");
  pages = []; $("pages").replaceChildren();
  for (let p = 0; p * per < lines.length; p++) {
    const c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d");
    c.style.maxWidth = "100%";
    x.fillStyle = "white"; x.fillRect(0, 0, W, H);
    if ($("paper").value === "ruled") { x.fillStyle = "#b3c7e6"; for (let i = 0; i < per; i++) x.fillRect(0, M + (i + 1) * step - step * 0.25, W, 2); }
    Object.assign(x, { font: spec, fillStyle: $("ink").value });
    lines.slice(p * per, (p + 1) * per).forEach((l, i) => x.fillText(l, M + Math.random() * 4, M + (i + 1) * step - step * 0.3 + Math.random() * 3));
    const blob = await new Promise((done) => c.toBlob(done, "image/png"));
    pages.push(new File([blob], `page-${p + 1}.png`, { type: "image/png" }));
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: pages[p].name, textContent: `Download page ${p + 1}` });
    $("pages").append(c, a);
  }
  $("status").textContent = `${pages.length} page(s).`;
};
$("pdf").onclick = () => { if (pages.length) dispatchEvent(new CustomEvent("send", { detail: { tool: "pdf", files: pages } })); };
