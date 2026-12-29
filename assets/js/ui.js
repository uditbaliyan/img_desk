// Page chrome only: theme, tool search, menu. Tool logic lives in the other modules.
const root = document.documentElement, toggle = document.getElementById("theme");
const apply = (t) => { root.dataset.theme = t; toggle.textContent = t === "dark" ? "Light mode" : "Dark mode"; };
let saved;
try { saved = localStorage.getItem("theme"); } catch {}
apply(saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
toggle.onclick = () => {
  apply(root.dataset.theme === "dark" ? "light" : "dark");
  try { localStorage.setItem("theme", root.dataset.theme); } catch {}
};
document.getElementById("search").oninput = (e) => {
  const q = e.target.value.trim().toLowerCase();
  let any = false;
  for (const group of document.querySelectorAll(".group")) {
    let shown = false;
    for (const card of group.querySelectorAll(".card")) {
      card.hidden = !card.textContent.toLowerCase().includes(q);
      shown ||= !card.hidden;
    }
    group.hidden = !shown;
    any ||= shown;
  }
  document.getElementById("no-match").hidden = any;
};
const menu = document.getElementById("menu");
addEventListener("hashchange", () => { menu.open = false; scrollTo(0, 0); });
menu.onclick = (e) => { if (e.target.closest("a")) menu.open = false; };
