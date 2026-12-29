const BASE = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
let ready;
async function init() {
  const { loadPyodide } = await import(BASE + "pyodide.mjs");
  const py = await loadPyodide({ indexURL: BASE });
  await py.loadPackage("pillow");
  py.FS.mkdirTree("/home/pyodide/ops");
  for (const f of ["__init__.py", "common.py", "resize.py", "compress.py", "edit.py", "design.py", "combine.py"]) {
    const r = await fetch(new URL(`../../app/ops/${f}`, import.meta.url));
    if (!r.ok) throw new Error(`Could not load ${f}. Reload the page.`);
    py.FS.writeFile(`/home/pyodide/ops/${f}`, await r.text());
  }
  py.runPython(`
import ops
def run(tool, data, options):
    data = [bytes(d) for d in data] if isinstance(data, list) else bytes(data)
    return ops.OPS[tool](data, options)
def zipped(files):
    return ops.make_zip(files)
`);
  return py;
}
const take = (proxy) => { const v = proxy.toJs(); proxy.destroy(); return v; };
onmessage = async ({ data: m }) => {
  try {
    const py = await (ready ??= init().catch((e) => { ready = null; throw e; }));
    const fn = py.globals.get(m.type === "zip" ? "zipped" : "run");
    const args = (m.type === "zip" ? [m.files] : [m.tool, m.data, m.options]).map((a) => py.toPy(a));
    postMessage({ ok: true, value: take(fn(...args)) });
    args.forEach((a) => a.destroy?.());
    fn.destroy();
  } catch (e) {
    // Python tracebacks end with "ErrorType: message"
    postMessage({ ok: false, error: String(e.message).trim().split("\n").pop().replace(/^\w+Error: /, "") });
  }
};
