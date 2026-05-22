import fs from "fs";
import path from "path";

import { fileURLToPath } from "url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");

const replacements = [
  [/shadow-\[var\(--elevation-1\)\]\s*/g, ""],
  [/shadow-\[var\(--elevation-2\)\]\s*/g, ""],
  [/shadow-\[var\(--elevation-3\)\]\s*/g, ""],
  [/hover:shadow-\[var\(--elevation-1\)\]\s*/g, ""],
  [/hover:shadow-\[var\(--elevation-2\)\]\s*/g, ""],
  [/hover:shadow-md\s*/g, ""],
  [/hover:shadow-2xl\s*/g, ""],
  [/\bshadow-xl\b/g, "shadow-none"],
  [/\bshadow-lg\b/g, "shadow-none"],
  [/\bshadow-md\b/g, "shadow-none"],
  [/\bshadow-sm\b/g, "shadow-none"],
  [/transition-shadow\b/g, "transition-colors"],
  [/(?<=\s)shadow(?=\s)/g, "shadow-none"],
  [/shadow-none shadow-violet-600\/25\s*/g, "shadow-none "],
];

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (/\.(tsx?|css)$/.test(ent.name) && !ent.name.endsWith(".mjs")) {
      let c = fs.readFileSync(p, "utf8");
      const o = c;
      for (const [re, rep] of replacements) c = c.replace(re, rep);
      if (c !== o) {
        fs.writeFileSync(p, c, "utf8");
        console.log("updated", path.relative(root, p));
      }
    }
  }
}

walk(root);
