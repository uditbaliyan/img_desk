// Result screen for compress: shows what the compress page stored.
const all = (s) => [...document.querySelectorAll(s)];
const named = (t) => all("main button").find((b) => b.textContent.includes(t));
const size = (n) => (n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const open = indexedDB.open("image-desk", 1);
open.onupgradeneeded = () => open.result.createObjectStore("f");
open.onsuccess = () => {
  const get = open.result.transaction("f").objectStore("f").get("result");
  get.onsuccess = () => show(get.result);
};
function show(r) {
  if (!r) return location.replace("compress_image_empty.html");
  const url = URL.createObjectURL(r.file), met = r.file.size <= r.target * 1024, saved = Math.round((1 - r.file.size / r.from) * 100);
  document.querySelector("main img").src = url;
  document.querySelector("main img").style.objectFit = "contain";
  const swaps = [
    [/48 KB, under your 50 KB limit/, met ? `${size(r.file.size)}, under your ${r.target} KB limit` : `${size(r.file.size)}, over your ${r.target} KB limit`],
    [/alpine_valley_01\.jpg[\s\S]*px/, `${r.file.name} · From ${size(r.from)} to ${size(r.file.size)} (${saved}% smaller) · ${r.w} × ${r.h} px`],
    [/Target 20 KB could not be reached[\s\S]*34 KB/, `Target ${r.target} KB could not be reached. Closest size is ${size(r.file.size)}`],
    [/High-detail PNG images cannot shrink[\s\S]*fixes:/, "Try one of these fixes:"],
  ];
  const walk = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
  let warning;
  for (let t; (t = walk.nextNode());) {
    if (/could not be reached/.test(t.data)) warning = t.parentElement;
    for (const [from, to] of swaps) t.data = t.data.replace(from, to);
  }
  // hide the whole warning card: the smallest block holding both its title and its fix buttons
  while (warning && !warning.contains(named("Convert to WebP"))) warning = warning.parentElement;
  if (warning && met) warning.style.display = "none";
  const download = named("Download");
  download.onclick = () => Object.assign(document.createElement("a"), { href: url, download: r.file.name }).click();
  named("Download all").style.display = "none";
  for (const name of ["Edit again", "Allow smaller", "Convert to WebP"]) {
    const b = named(name);
    if (b) b.onclick = () => { location.href = "compress_image_loaded.html"; };
  }
  named("Start over").onclick = () => { location.href = "compress_image_empty.html"; };
}
