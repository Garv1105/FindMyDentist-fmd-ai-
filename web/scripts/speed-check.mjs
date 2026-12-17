// Fails when a page ships more than its budget. Needs a build: `npm run build && npm run speed`.
// Counts the scripts and styles the first HTML asks for, compressed, the way a visitor downloads them.
import { spawn } from "node:child_process";
import { gzipSync } from "node:zlib";

// KB compressed: about 15% above today's size. Raise one only for a reason worth the wait.
const BUDGET = JSON.parse(process.env.SPEED_BUDGET ?? "null") ?? { "/": [330, 55], "/explore": [300, 55], "/dentists": [300, 55], "/scholar": [330, 55], "/login": [300, 55], "/jobs": [255, 55], "/assistant": [330, 55] };
const PORT = 3199;
const base = `http://localhost:${PORT}`;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { stdio: "ignore" });
const size = async (p) => gzipSync(Buffer.from(await (await fetch(base + p)).arrayBuffer())).length;
let bad = 0;
try {
  for (let i = 0; ; i++) {
    try {
      await fetch(base + "/login");
      break;
    } catch (e) {
      if (i > 60) throw e;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  for (const [page, [js, css]] of Object.entries(BUDGET)) {
    const html = await (await fetch(base + page)).text();
    const all = [...new Set([...html.matchAll(/\/_next\/static\/[^"'\ )]+?\.(?:js|css)/g)].map((m) => m[0]))];
    if (!all.some((f) => f.endsWith(".js"))) throw new Error(`${page}: no scripts found, is it built?`);
    let j = 0, c = 0;
    for (const f of all) f.endsWith(".css") ? (c += await size(f)) : (j += await size(f));
    [j, c] = [Math.round(j / 1024), Math.round(c / 1024)];
    const over = j > js || c > css;
    bad += over;
    console.log(`${over ? "TOO BIG" : "ok"}  ${page}  scripts ${j}/${js} KB  styles ${c}/${css} KB`);
  }
} finally {
  server.kill();
}
process.exit(bad ? 1 : 0);
