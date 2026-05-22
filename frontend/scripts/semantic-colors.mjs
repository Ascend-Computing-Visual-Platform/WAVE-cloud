import fs from "node:fs";
import path from "node:path";

const srcRoot = path.join(process.cwd(), "src");
const exclude = new Set([
  "WorkflowCanvas.tsx",
  "EmptyPromptNode.tsx",
  "WorkflowOutputNode.tsx",
  "WorkflowInputNode.tsx",
  "WorkflowNode.tsx",
  "GraphEditor.tsx",
]);

const replacements = [
  [/text-gray-900\b/g, "text-foreground"],
  [/text-gray-800\b/g, "text-foreground"],
  [/text-gray-700\b/g, "text-foreground"],
  [/text-gray-600\b/g, "text-muted-foreground"],
  [/text-gray-500\b/g, "text-muted-foreground"],
  [/text-gray-400\b/g, "text-muted-foreground"],
  [/text-gray-300\b/g, "text-muted-foreground"],
  [/text-gray-200\b/g, "text-muted-foreground"],
  [/text-gray-100\b/g, "text-foreground"],
  [/border-gray-900\b/g, "border-border"],
  [/border-gray-800\b/g, "border-border"],
  [/border-gray-700\b/g, "border-border"],
  [/border-gray-600\b/g, "border-border"],
  [/border-gray-500\b/g, "border-border"],
  [/border-gray-400\b/g, "border-border"],
  [/border-gray-300\b/g, "border-border"],
  [/border-gray-200\b/g, "border-border"],
  [/border-gray-100\b/g, "border-border"],
  [/bg-gray-900\b/g, "bg-muted"],
  [/bg-gray-800\b/g, "bg-muted"],
  [/bg-gray-700\b/g, "bg-muted"],
  [/bg-gray-600\b/g, "bg-muted"],
  [/bg-gray-500\b/g, "bg-muted"],
  [/bg-gray-400\b/g, "bg-muted"],
  [/bg-gray-300\b/g, "bg-muted"],
  [/bg-gray-200\b/g, "bg-muted"],
  [/bg-gray-100\b/g, "bg-muted"],
  [/bg-gray-50\b/g, "bg-muted/50"],
  [/hover:bg-gray-50\b/g, "hover:bg-muted/50"],
  [/hover:bg-gray-100\b/g, "hover:bg-muted/50"],
  [/hover:bg-gray-200\b/g, "hover:bg-muted"],
  [/hover:text-gray-900\b/g, "hover:text-foreground"],
  [/hover:text-gray-700\b/g, "hover:text-foreground"],
  [/\bbg-white\b/g, "bg-background"],
  [/\btext-brand\b/g, "text-primary"],
  [/\bbg-brand\b/g, "bg-primary"],
  [/\bborder-brand\b/g, "border-primary"],
];

function walk(dir, files = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, files);
    else if (/\.(tsx|ts)$/.test(ent.name)) files.push(p);
  }
  return files;
}

let changed = 0;
for (const file of walk(srcRoot)) {
  if (exclude.has(path.basename(file))) continue;
  const orig = fs.readFileSync(file, "utf8");
  let next = orig;
  for (const [re, rep] of replacements) next = next.replace(re, rep);
  if (next !== orig) {
    fs.writeFileSync(file, next, "utf8");
    changed++;
  }
}
console.log(`Updated ${changed} files`);
