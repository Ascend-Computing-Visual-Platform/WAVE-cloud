#!/usr/bin/env python3
"""Generate THIRD-PARTY-NOTICES.md from the dependency manifests.

Sources of truth:
  * requirements.txt / requirements-dev.txt  (backend, direct dependencies only)
  * frontend/package.json                   (direct dependencies only)
  * node_modules/*/package.json             (license field of the installed tree)

Python licence metadata comes from the PyPI JSON API (network required; the
script degrades to "unknown" per package instead of failing). For `uv` users,
the versions in requirements.txt are treated as the reference.

Usage:  python3 scripts/gen_third_party_notices.py [--check]
        --check   exit 1 if THIRD-PARTY-NOTICES.md is out of date
"""

from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "THIRD-PARTY-NOTICES.md"

HEADER = """# Third-party notices

本文件列出仓库直接依赖（含随仓库分发的第三方资产）的许可证与归属要求。
**由 `scripts/gen_third_party_notices.py` 生成**，请勿手工编辑；依赖变化后重新生成：

```bash
python3 scripts/gen_third_party_notices.py
```

说明：下面只列**直接依赖**，传递依赖沿各自的许可证随包分发。许可证信息取自 PyPI 元数据与已安装的 npm 包；
若某条显示 `unknown`，请以该包发布页的 LICENSE 为准，并在此处补充。
"""

FONTAWESOME = """
## 随仓库分发的第三方资产

### Font Awesome Free

`frontend/public/fontawesome/` 下的 `subset.css` 与 `webfonts/*.woff2` 来自
[Font Awesome Free](https://fontawesome.com/)，按 *Font Awesome Free License* 分发：

- Icons: CC BY 4.0
- Fonts: SIL OFL 1.1
- Code: MIT

完整许可文本见 <https://fontawesome.com/license/free>。分发时需保留署名（本文件即为该署名）。
"""


def parse_requirements(path: Path) -> list[str]:
    specs = []
    if not path.exists():
        return specs
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or line.startswith("-r"):
            continue
        name = re.split(r"[<>=!\[;]", line, maxsplit=1)[0].strip()
        if name:
            specs.append((name, line))
    return specs


def pypi_license(name: str) -> str:
    url = f"https://pypi.org/pypi/{name}/json"
    try:
        with urllib.request.urlopen(url, timeout=20) as resp:  # noqa: S310
            info = json.load(resp)["info"]
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, KeyError, json.JSONDecodeError):
        return "unknown"
    lic = (info.get("license_expression") or "").strip()  # PEP 639, preferred
    legacy = (info.get("license") or "").strip()
    if not lic and legacy and legacy.upper() != "UNKNOWN" and len(legacy) <= 60 and "\n" not in legacy:
        lic = legacy
    if not lic:
        for classifier in info.get("classifiers", []):
            if classifier.startswith("License ::"):
                lic = classifier.replace("License ::", "").replace("::", "/").strip()
                break
    return lic or "unknown"


def npm_direct() -> list[tuple[str, str, str]]:
    pkg = json.loads((ROOT / "frontend" / "package.json").read_text(encoding="utf-8"))
    rows = []
    for section in ("dependencies", "devDependencies", "optionalDependencies"):
        for name, spec in sorted(pkg.get(section, {}).items()):
            manifest = ROOT / "frontend" / "node_modules" / name / "package.json"
            license_name = "unknown"
            if manifest.exists():
                try:
                    data = json.loads(manifest.read_text(encoding="utf-8"))
                    lic = data.get("license") or data.get("licenses")
                    if isinstance(lic, list):
                        lic = ", ".join(item.get("type", "?") for item in lic if isinstance(item, dict))
                    elif isinstance(lic, dict):
                        lic = lic.get("type", "unknown")
                    license_name = lic or "unknown"
                except (OSError, json.JSONDecodeError):
                    pass
            rows.append((name, spec, license_name))
    return rows


def main() -> int:
    python_rows = []
    for req in ("requirements.txt", "requirements-dev.txt"):
        for name, line in parse_requirements(ROOT / req):
            python_rows.append((name, line, pypi_license(name), req))
    # de-duplicate by package name, preferring requirements.txt
    seen: dict[str, tuple] = {}
    for row in python_rows:
        seen.setdefault(row[0], row)
    python_rows = [seen[key] for key in sorted(seen)]

    lines = [HEADER, "## Python（直接依赖）\n",
             "| 包 | 约束 | 许可证 | 声明于 |", "|---|---|---|---|"]
    for name, line, lic, src in python_rows:
        lines.append(f"| `{name}` | `{line.split(';')[0].strip()}` | {lic} | `{src}` |")

    lines += ["", "## npm（直接依赖）\n", "| 包 | 约束 | 许可证 |", "|---|---|---|"]
    for name, spec, lic in npm_direct():
        lines.append(f"| `{name}` | `{spec}` | {lic} |")

    lines.append(FONTAWESOME)
    lines.append("""
## 需要留意的许可证

- **AGPL-3.0（已隔离为可选依赖）**：`ultralytics` 以 AGPL-3.0 分发，且被 `backend/app/routers/detect.py`、
  `tools/wave_train.py` 等代码使用。为保持本仓库在 Apache-2.0 下许可干净，它**不在** `requirements.txt`（默认安装）中，
  而是放在 `requirements-yolo.txt`：需要 YOLO 训练/推理时显式安装，此时 ultralytics 自身以及你分发/提供网络服务的
  组合作品需按 AGPL-3.0 履约。代码侧的导入已做惰性化处理，缺失时给出可执行的提示而不是 ImportError。
  `requirements-dev.txt` 仍包含它，因此 CI 会继续覆盖 YOLO 相关路径（CI 内使用属于内部使用，不构成分发）。
- **LGPL（弱 copyleft）**：`paramiko`（LGPL-2.1，仅被设备 SSH 工具使用）与 `psycopg`（LGPL-3.0-only）。
  作为独立依赖动态使用不要求本仓库开源，但分发时必须保留其许可证与版权声明，修改其源码需按 LGPL 提供修改部分。
  若希望彻底移除非宽松许可证依赖，可把 `paramiko` 从运行依赖移到 `tools/requirements.txt`（见依赖升级清单）。
- **MIT-CMU**：`pillow` 使用该许可（HPND/MIT-CMU），非标准 MIT，保留版权与许可声明即可。
""")
    content = "\n".join(lines).rstrip() + "\n"

    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != content:
            print("THIRD-PARTY-NOTICES.md is out of date; run scripts/gen_third_party_notices.py")
            return 1
        print("THIRD-PARTY-NOTICES.md is up to date")
        return 0

    OUT.write_text(content, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)} ({len(python_rows)} python, {len(npm_direct())} npm entries)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
