#!/usr/bin/env node
/**
 * 扫描前端源码中的 Font Awesome 图标使用，生成子集化所需的图标清单。
 * 输出: scripts/fa-subset/used-icons.json
 *   { solid: ["\uf0e7", ...], regular: [...], brands: [...] }  码点数组
 *   { solidNames: [...], regularNames: [...], brandsNames: [...] } 图标名（调试用）
 *
 * 分类规则:
 *  - `(fas|fa-solid) fa-<name>` → solid
 *  - `(far|fa-regular) fa-<name>` → regular
 *  - `(fab|fa-brands) fa-<name>` → brands
 *  - `(fal|fad|fak) fa-<name>` → Pro 图标，回退到 solid（fal/fad）或 brands（fak brands 类）
 *  - `fa fa-<name>` → solid（FA 通用类默认渲染 solid weight）
 *  - `"fa-<name>"` 裸字符串（配置数据，动态渲染时前缀写死在组件里）
 *    - 通过 shellMenuIcon() 渲染的 → solid
 *    - 其余 → regular（全站默认）
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = path.join(frontendRoot, "src");

/** 解析 all.min.css，返回 图标名 -> 码点 映射（含别名） */
function parseIconCodepoints(cssPath) {
  const css = fs.readFileSync(cssPath, "utf8");
  const map = new Map();
  const ruleRe = /\.(fa-[a-z0-9-]+)((?:,\.fa-[a-z0-9-]+)*)\{--fa:"\\u?([0-9a-f]+)"/gi;
  let m;
  while ((m = ruleRe.exec(css)) !== null) {
    const names = [m[1], ...(m[2] ? m[2].split(",").filter(Boolean) : [])];
    const cp = m[3];
    for (const n of names) {
      map.set(n.replace(/^\./, "").replace(/^fa-/, ""), cp);
    }
  }
  return map;
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p, []));
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) out.push(p);
  }
  return out;
}

const files = walk(srcDir);
const stylePairs = { fas: new Set(), far: new Set(), fab: new Set() };
const bareNames = new Set();
/** 裸字符串中通过 shellMenuIcon() 渲染为 fa-solid 的图标名 */
const bareSolidNames = new Set();

/** FA 修饰类（非图标）：fa-fw / fa-spin / fa-lg / fa-xs / fa-2x ... */
const MODIFIER_CLASSES = new Set([
  "fw", "spin", "pulse", "lg", "xs", "sm", "xl", "inverse", "border", "li",
  "1x", "2x", "3x", "4x", "5x", "6x", "7x", "8x", "9x", "10x",
  "rotate-90", "rotate-180", "rotate-270", "flip", "flip-horizontal", "flip-vertical",
  "stack", "stack-1x", "stack-2x", "pull-left", "pull-right",
]);

/** shellNavLinkClass.ts 的 SHELL_NAV_ICON_ALIASES 键：运行时映射到 Free 图标，无需入子集 */
const ALIAS_RESOLVED_NAMES = new Set([
  "planet-ringed", "arrow-up-arrow-down", "arrow-down-arrow-up",
  "grid-2", "chart-network", "sparkles",
]);

/** 样式类名（fa-solid / fa-brands / fa-static 等），非图标 */
const STYLE_CLASS_NAMES = new Set(["solid", "regular", "brands", "static"]);

function isModifier(name) {
  return (
    MODIFIER_CLASSES.has(name) ||
    ALIAS_RESOLVED_NAMES.has(name) ||
    STYLE_CLASS_NAMES.has(name)
  );
}

/**
 * 前缀到分类的映射：
 *   fas / fa-solid → fas (solid)
 *   far / fa-regular → far (regular)
 *   fab / fa-brands → fab (brands)
 *   fal / fad → fas (Pro light/duotone 回退到 solid，Free 中 solid weight 有字形)
 *   fak → fas (Pro Kit 回退到 solid)
 *   fa → fas (FA 通用类默认渲染 solid weight)
 */
const PREFIX_STYLE_MAP = {
  fas: "fas", "fa-solid": "fas",
  far: "far", "fa-regular": "far",
  fab: "fab", "fa-brands": "fab",
  fal: "fas", fad: "fas", fak: "fas",
  fa: "fas",
};

// 匹配所有已知 FA 前缀 + fa-xxx 图标名
const pairRe = /\b(fas|far|fab|fa-solid|fa-regular|fa-brands|fal|fad|fak|fa)\s+fa-([a-z0-9-]+)\b/g;
// 匹配裸字符串 "fa-xxx"（配置数据中的图标名）
const bareRe = /"fa-([a-z0-9-]+)"/g;
// 匹配模板字符串中的 fa-xxx
const bareTemplateRe = /`(?:[^`]*\$\{[^}]*\})?[^`]*fa-([a-z0-9-]+)[^`]*`/g;

/**
 * 判断裸字符串图标是否通过 shellMenuIcon() 渲染为 fa-solid。
 * shellMenuIcon() 用于 ShellListMenuItem 组件（账户菜单、项目菜单等），
 * 这些组件的 icon prop 传入裸 "fa-xxx" 字符串，运行时被 shellMenuIcon() 转为 "fa-solid fa-xxx"。
 *
 * 检测方式：搜索 icon="fa-xxx" 模式，如果所在行附近有 ShellListMenuItem 或 shellMenuIcon，
 * 则该图标应归入 solid。
 */
const shellMenuIconRe = /(?:ShellListMenuItem|shellMenuIcon|LockedHelpRow).*?icon\s*=\s*["{`]fa-([a-z0-9-]+)/g;

for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  let m;

  // 扫描成对前缀 (fas/far/fab/fa-solid/fa-regular/fa-brands/fal/fad/fak/fa) + fa-xxx
  while ((m = pairRe.exec(src)) !== null) {
    if (!isModifier(m[2])) {
      const style = PREFIX_STYLE_MAP[m[1]] || "far";
      stylePairs[style].add(m[2]);
    }
  }

  // 扫描裸字符串 "fa-xxx"
  while ((m = bareRe.exec(src)) !== null) {
    if (!isModifier(m[1])) bareNames.add(m[1]);
  }

  // 扫描模板字符串中的 fa-xxx
  while ((m = bareTemplateRe.exec(src)) !== null) {
    if (!isModifier(m[1])) bareNames.add(m[1]);
  }

  // 扫描通过 shellMenuIcon() 渲染的裸字符串图标（归入 solid）
  while ((m = shellMenuIconRe.exec(src)) !== null) {
    if (!isModifier(m[1])) bareSolidNames.add(m[1]);
  }
}

// 查找 all.min.css：优先 scripts/fa-subset（生成子集的来源），回退 public，再回退 node_modules
let allCssPath = path.join(frontendRoot, "scripts/fa-subset/all.min.css");
if (!fs.existsSync(allCssPath)) {
  const pubPath = path.join(frontendRoot, "public/fontawesome/all.min.css");
  if (fs.existsSync(pubPath)) {
    allCssPath = pubPath;
  } else {
    const nmPath = path.join(frontendRoot, "node_modules/@fortawesome/fontawesome-free/css/all.min.css");
    if (fs.existsSync(nmPath)) {
      allCssPath = nmPath;
    } else {
      console.error("[fa-subset] 找不到 all.min.css，请先运行 copy-fontawesome.mjs 或 npm install");
      process.exit(1);
    }
  }
}
console.log(`[fa-subset] 使用 all.min.css: ${allCssPath}`);

const iconMap = parseIconCodepoints(allCssPath);

// 裸字符串图标分类：
//   - 通过 shellMenuIcon() 渲染的 → solid
//   - 其余裸字符串运行时前缀不确定（ThemeToggle、AccountMenu、EmptyState 等
//     常以 fa-solid 渲染），因此同时归入 solid 与 regular 双保险：
//     solid 是 Free 全集（必有字形），regular 仅覆盖部分图标（pyftsubset 自动跳过缺失）。
//   - 带显式前缀的（fas/far/fa-solid/fa-regular 等）按前缀分类，前缀即运行时会用到的字重。
const regularNames = new Set([...stylePairs.far, ...bareNames]);
const solidNames = new Set([...stylePairs.fas, ...bareSolidNames, ...bareNames]);
const brandsNames = new Set(stylePairs.fab);

function codepoints(names) {
  const cps = new Set();
  for (const n of names) {
    const cp = iconMap.get(n);
    if (cp) cps.add(cp);
    else missing.push(n);
  }
  return [...cps];
}

const missing = [];

const result = {
  solid: codepoints(solidNames),
  regular: codepoints(regularNames),
  brands: codepoints(brandsNames),
  solidNames: [...solidNames].sort(),
  regularNames: [...regularNames].sort(),
  brandsNames: [...brandsNames].sort(),
  missingNames: [...new Set(missing)].sort(),
};

const outDir = path.join(frontendRoot, "scripts/fa-subset");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "used-icons.json"), JSON.stringify(result, null, 2));

console.log(
  `icons: solid=${result.solid.length} regular=${result.regular.length} brands=${result.brands.length}`,
);
console.log(
  `total codepoints=${result.solid.length + result.regular.length + result.brands.length}`,
);
if (result.missingNames.length > 0) {
  console.log(`missing (not in FA Free): ${result.missingNames.join(", ")}`);
}
