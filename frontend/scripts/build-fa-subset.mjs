#!/usr/bin/env node
/**
 * 基于 scripts/fa-subset/used-icons.json 生成 Font Awesome 子集字体 + 子集 CSS。
 * 步骤:
 *   1. 调用 pyftsubset 对三个 woff2 字体做码点子集化
 *   2. 从 all.min.css 抽取所用图标的 --fa 规则 + @font-face + 基础规则，生成 subset.css
 * 输出:
 *   public/fontawesome/subset.css
 *   public/fontawesome/webfonts/fa-solid-900.woff2  (子集覆盖)
 *   public/fontawesome/webfonts/fa-regular-400.woff2 (子集覆盖)
 *   public/fontawesome/webfonts/fa-brands-400.woff2  (子集覆盖)
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const icons = JSON.parse(
  fs.readFileSync(path.join(frontendRoot, "scripts/fa-subset/used-icons.json"), "utf8"),
);

const webfontsOutDir = path.join(frontendRoot, "public/fontawesome/webfonts");
const webfontsSrcDir = path.join(frontendRoot, "scripts/fa-subset/webfonts");

/** 读取源字体的 cmap（码点集合，hex 字符串形式，无零填充以对齐 used-icons.json） */
function getFontCmap(fontFile) {
  const py = [
    "from fontTools.ttLib import TTFont",
    `cmap = TTFont(${JSON.stringify(path.join(webfontsSrcDir, fontFile))}).getBestCmap()`,
    'print(" ".join(f"{c:x}" for c in sorted(cmap)))',
  ].join("; ");
  const out = execSync(`python3 -c ${JSON.stringify(py)}`, { encoding: "utf8" }).trim();
  return new Set(out.split(/\s+/).filter(Boolean));
}

const origRegCmap = getFontCmap("fa-regular-400.woff2");
const origSolidCmap = getFontCmap("fa-solid-900.woff2");

// far → solid 回退：FA Free 部分图标（如 fa-bolt / fa-lock / fa-gear）只有 solid 字形，
// regular 字体没有对应码点。代码中 `far fa-xxx` 用法在这些图标上原本就渲染空白
// （全量字体时代同样如此）。这些图标必须经由 solid 字体渲染，因此其码点要并入 solid 子集。
const farFallbackCps = icons.regular.filter(
  (cp) => !origRegCmap.has(cp) && origSolidCmap.has(cp),
);

function subsetFont(fontFile, codepoints) {
  if (codepoints.length === 0) {
    console.log(`[fa-subset] ${fontFile}: 无码点，跳过`);
    return;
  }
  const src = path.join(webfontsSrcDir, fontFile);
  if (!fs.existsSync(src)) {
    console.warn(`[fa-subset] 源字体不存在: ${src}`);
    return;
  }
  const out = path.join(webfontsOutDir, fontFile);
  fs.mkdirSync(webfontsOutDir, { recursive: true });
  const unicodes = codepoints.join(",");
  execSync(
    `python3 -m fontTools.subset "${src}" --unicodes=${unicodes} --flavor=woff2 --output-file="${out}" ` +
      `--no-hinting --desubroutinize --no-layout-closure --layout-features='*' --name-IDs='*'`,
    { stdio: "inherit" },
  );
  console.log(`[fa-subset] ${fontFile}: ${codepoints.length} 码点 -> ${out}`);
}

// solid 子集 = fas 用法码点 ∪ far 回退码点（这些图标会经 solid 字体渲染）
subsetFont(
  "fa-solid-900.woff2",
  [...new Set([...icons.solid, ...farFallbackCps])],
);
// regular 子集：仅含 regular 字体实有的字形（pyftsubset 自动跳过不存在的）
subsetFont("fa-regular-400.woff2", icons.regular);
subsetFont("fa-brands-400.woff2", icons.brands);
console.log(
  `[fa-subset] far→solid 回退码点: ${farFallbackCps.length}（并入 solid 子集）`,
);

// ---- 生成 subset.css ----
const allCss = fs.readFileSync(
  path.join(frontendRoot, "scripts/fa-subset/all.min.css"),
  "utf8",
);

// @font-face 规则：仅 woff2（浏览器支持已普及），URL 指向子集字体
const fontFaces = [
  `@font-face{font-family:"Font Awesome 6 Brands";font-style:normal;font-weight:400;font-display:block;src:url(/fontawesome/webfonts/fa-brands-400.woff2) format("woff2")}`,
  `@font-face{font-family:"Font Awesome 6 Free";font-style:normal;font-weight:400;font-display:block;src:url(/fontawesome/webfonts/fa-regular-400.woff2) format("woff2")}`,
  `@font-face{font-family:"Font Awesome 6 Free";font-style:normal;font-weight:900;font-display:block;src:url(/fontawesome/webfonts/fa-solid-900.woff2) format("woff2")}`,
].join("\n");

// 基础规则：显示行为 + font-family/weight 映射 + content:var(--fa) + 工具类
// font-family/weight 规则决定图标用哪个字体文件渲染，缺失则图标完全不显示
const baseRules = [
  ".fa,.fa-brands,.fa-regular,.fa-solid,.fab,.far,.fas{-moz-osx-font-smoothing:grayscale;-webkit-font-smoothing:antialiased;display:var(--fa-display,inline-block);font-style:normal;font-variant:normal;line-height:1;text-rendering:auto}",
  '.fa{font-family:var(--fa-style-family,"Font Awesome 6 Free");font-weight:var(--fa-style,900)}',
  '.fa-classic,.fa-regular,.fa-solid,.far,.fas{font-family:"Font Awesome 6 Free"}',
  '.fa-brands,.fab{font-family:"Font Awesome 6 Brands"}',
  ".fa-brands,.fab{font-weight:400}",
  ".fa-regular,.far{font-weight:400}",
  ".fa-solid,.fas{font-weight:900}",
  ".fa-brands:before,.fa-regular:before,.fa-solid:before,.fa:before,.fab:before,.far:before,.fas:before{content:var(--fa)}",
  ".fa-fw{text-align:center;width:1.25em}",
  ".fa-li{left:calc(var(--fa-li-width, 2em)*-1);position:absolute;text-align:center;width:var(--fa-li-width,2em);line-height:inherit}",
  ".fa-ul{list-style-type:none;margin-left:var(--fa-li-margin,2.5em);padding-left:0}",
  ".fa-ul>li{position:relative}",
  ".fa-spin{animation-delay:var(--fa-animation-delay,0s);animation-direction:var(--fa-animation-direction,normal);animation-name:fa-spin;animation-duration:var(--fa-animation-duration,2s);animation-iteration-count:var(--fa-animation-iteration-count,infinite);animation-timing-function:var(--fa-animation-timing,linear)}",
  "@keyframes fa-spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}",
  ".fa-inverse{color:var(--fa-inverse,#fff)}",
].join("\n");

// 使用中的图标规则
// 解析 all.min.css 全部图标规则：码点 -> 该码点的所有图标名（含别名）
const usedNames = new Set([
  ...icons.solidNames,
  ...icons.regularNames,
  ...icons.brandsNames,
]);
const ruleRe = /\.(fa-[a-z0-9-]+)((?:,\.fa-[a-z0-9-]+)*)\{--fa:"\\?u?([0-9a-f]+)"/g;
const codepointToNames = new Map();
let m;
while ((m = ruleRe.exec(allCss)) !== null) {
  // m[1] = "fa-xxx"，m[2] = ",.fa-yyy,.fa-zzz"，m[3] = 纯 hex 码点（去掉 \ 前缀）
  const names = [
    m[1],
    ...(m[2] ? m[2].split(",").filter(Boolean).map((n) => n.replace(/^\./, "")) : []),
  ];
  const cp = m[3];
  if (!codepointToNames.has(cp)) codepointToNames.set(cp, []);
  codepointToNames.get(cp).push(...names);
}

// 仅输出使用中的图标，所有选择器统一加 . 前缀
const iconRules = [];
const emittedCps = new Set();
for (const cp of allCss.length > 0 ? codepointToNames.keys() : []) {
  const names = codepointToNames.get(cp);
  if (!names.some((n) => usedNames.has(n.replace(/^fa-/, "")))) continue;
  const selectors = names.map((n) => `.${n}`);
  iconRules.push(`${selectors.join(",")}{--fa:"\\${cp}"}`);
  emittedCps.add(cp);
}

// far → solid 回退规则（CSS 覆盖）：对"源 regular 字体缺失码点"的图标生成
// `.far.fa-xxx{font-weight:900}`，强制用 solid 字体渲染，使其可见。
// 必须带 !important：src/index.css 中有 `.far{font-weight:400 !important}`（FA5 兼容遗留），
// 无 !important 的回退会被其压过导致仍按 regular 渲染而空白。
const farFallbackRules = [];
for (const cp of farFallbackCps) {
  const names = codepointToNames.get(cp) ?? [];
  if (names.length === 0) continue;
  const selectors = [];
  for (const n of names) {
    selectors.push(`.far.${n}`, `.fa-regular.${n}`);
  }
  farFallbackRules.push(`${selectors.join(",")}{font-weight:900!important}`);
}

const subsetCss = `/*! Font Awesome 6 Free 子集 — 由 scripts/generate-fa-subset.mjs 生成，勿手改 */
${fontFaces}
${baseRules}
${iconRules.join("\n")}
${farFallbackRules.join("\n")}
`;

const outCss = path.join(frontendRoot, "public/fontawesome/subset.css");
fs.writeFileSync(outCss, subsetCss);
const size = (fs.statSync(outCss).size / 1024).toFixed(1);
console.log(`[fa-subset] subset.css 已生成: ${outCss} (${size} KB, ${iconRules.length} 条图标规则, ${farFallbackRules.length} 条 far→solid 回退)`);
