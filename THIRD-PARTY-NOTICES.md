# Third-party notices

本文件列出仓库直接依赖（含随仓库分发的第三方资产）的许可证与归属要求。
**由 `scripts/gen_third_party_notices.py` 生成**，请勿手工编辑；依赖变化后重新生成：

```bash
python3 scripts/gen_third_party_notices.py
```

说明：下面只列**直接依赖**，传递依赖沿各自的许可证随包分发。许可证信息取自 PyPI 元数据与已安装的 npm 包；
若某条显示 `unknown`，请以该包发布页的 LICENSE 为准，并在此处补充。

## Python（直接依赖）

| 包 | 约束 | 许可证 | 声明于 |
|---|---|---|---|
| `Pillow` | `Pillow>=12.3,<13   # 12.3.0 是清掉 13 项公告的最低版本` | MIT-CMU | `requirements.txt` |
| `PyJWT` | `PyJWT[crypto]>=2.15,<3` | MIT | `requirements.txt` |
| `PyYAML` | `PyYAML>=6.0,<7` | MIT | `requirements.txt` |
| `alembic` | `alembic>=1.14,<2` | MIT | `requirements.txt` |
| `alibabacloud-pai-dlc20201203` | `alibabacloud-pai-dlc20201203==1.4.17` | Apache License 2.0 | `requirements.txt` |
| `alibabacloud-tea-openapi` | `alibabacloud-tea-openapi>=0.3.15,<0.4` | Apache License 2.0 | `requirements.txt` |
| `bcrypt` | `bcrypt==4.0.1` | Apache-2.0 | `requirements.txt` |
| `esdk-obs-python` | `esdk-obs-python==3.24.6.1` | Apache-2.0 | `requirements.txt` |
| `fastapi` | `fastapi==0.141.1` | MIT | `requirements.txt` |
| `flake8` | `flake8>=7.1,<8` | MIT | `requirements-dev.txt` |
| `gunicorn` | `gunicorn>=22,<24` | MIT | `requirements.txt` |
| `httpx` | `httpx==0.28.1` | BSD-3-Clause | `requirements.txt` |
| `langchain-core` | `langchain-core>=1.6.5,<2` | MIT | `requirements.txt` |
| `langchain-openai` | `langchain-openai>=1.6.6,<2` | MIT | `requirements.txt` |
| `langgraph` | `langgraph>=1.2.12,<2` | MIT | `requirements.txt` |
| `langgraph-checkpoint` | `langgraph-checkpoint>=4.1.1,<5` | MIT | `requirements.txt` |
| `langgraph-checkpoint-sqlite` | `langgraph-checkpoint-sqlite>=3.1.1,<4` | MIT | `requirements.txt` |
| `langgraph-sdk` | `langgraph-sdk>=0.3.15,<0.5` | MIT | `requirements.txt` |
| `mcp` | `mcp>=1.27.2,<2` | MIT | `requirements.txt` |
| `numpy` | `numpy>=1.26,<3` | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 | `requirements.txt` |
| `onnx` | `onnx>=1.17,<2` | Apache-2.0 | `requirements-dev.txt` |
| `onnxruntime` | `onnxruntime>=1.20,<2` | MIT License | `requirements.txt` |
| `oss2` | `oss2==2.19.1` | OSI Approved / MIT License | `requirements.txt` |
| `paramiko` | `paramiko>=5.0,<6` | LGPL-2.1 | `requirements.txt` |
| `passlib` | `passlib[bcrypt]==1.7.4` | BSD | `requirements.txt` |
| `psycopg` | `psycopg[binary]==3.2.13` | LGPL-3.0-only | `requirements.txt` |
| `pydantic-settings` | `pydantic-settings==2.6.1` | MIT | `requirements.txt` |
| `pymysql` | `pymysql==1.1.1` | MIT | `requirements.txt` |
| `pytest` | `pytest>=8.3,<9` | MIT | `requirements-dev.txt` |
| `pytest-cov` | `pytest-cov>=5,<6` | MIT | `requirements-dev.txt` |
| `pytest-xdist` | `pytest-xdist>=3.6,<4` | MIT | `requirements-dev.txt` |
| `python-multipart` | `python-multipart==0.0.32` | Apache-2.0 | `requirements.txt` |
| `python-socketio` | `python-socketio==5.17.0` | MIT | `requirements.txt` |
| `sqlalchemy` | `sqlalchemy==2.0.36` | MIT | `requirements.txt` |
| `sse-starlette` | `sse-starlette>=3.4.11,<4   # CI 用 aliyun 镜像作唯一 index，该镜像目前最高 3.4.11；3.4.11 经 pip-audit 复核无已知漏洞` | BSD-3-Clause | `requirements.txt` |
| `starlette` | `starlette>=1.3.1,<2   # 1.3.1 是清掉 Host/路径校验与 form 限额等 5 项公告的最低版本` | BSD-3-Clause | `requirements.txt` |
| `structlog` | `structlog>=24.1.0,<25` | MIT OR Apache-2.0 | `requirements.txt` |
| `uvicorn` | `uvicorn[standard]==0.32.1` | BSD-3-Clause | `requirements.txt` |

## npm（直接依赖）

| 包 | 约束 | 许可证 |
|---|---|---|
| `@antv/g2plot` | `^2.4.35` | MIT |
| `@codemirror/lang-json` | `^6.0.2` | MIT |
| `@codemirror/lang-xml` | `^6.1.0` | MIT |
| `@fontsource/roboto` | `^5.2.10` | OFL-1.1 |
| `@fortawesome/fontawesome-free` | `6.7.2` | (CC-BY-4.0 AND OFL-1.1 AND MIT) |
| `@radix-ui/react-slot` | `^1.2.4` | MIT |
| `@uiw/react-codemirror` | `^4.25.10` | MIT |
| `@uiw/react-md-editor` | `^4.1.1` | MIT |
| `@xyflow/react` | `^12.8.6` | MIT |
| `axios` | `^1.9.0` | MIT |
| `class-variance-authority` | `^0.7.1` | Apache-2.0 |
| `clsx` | `^2.1.1` | MIT |
| `framer-motion` | `^12.39.0` | MIT |
| `i18next` | `^26.3.0` | MIT |
| `lucide-react` | `^1.16.0` | ISC |
| `qrcode` | `^1.5.4` | MIT |
| `radix-ui` | `^1.4.3` | MIT |
| `react` | `^19.2.6` | MIT |
| `react-dom` | `^19.2.6` | MIT |
| `react-i18next` | `^17.0.8` | MIT |
| `react-markdown` | `^10.1.0` | MIT |
| `react-resizable-panels` | `^4.11.1` | MIT |
| `react-router-dom` | `^7.18.2` | MIT |
| `remark-breaks` | `^4.0.0` | MIT |
| `remark-gfm` | `^4.0.1` | MIT |
| `socket.io-client` | `^4.8.1` | MIT |
| `sonner` | `^2.0.7` | MIT |
| `tailwind-merge` | `^3.6.0` | MIT |
| `zustand` | `^5.0.5` | MIT |
| `@codemirror/autocomplete` | `^6.20.3` | MIT |
| `@codemirror/lint` | `^6.9.7` | MIT |
| `@codemirror/state` | `^6.7.1` | MIT |
| `@codemirror/view` | `^6.43.6` | MIT |
| `@eslint/js` | `^10.0.1` | MIT |
| `@tailwindcss/vite` | `^4.3.0` | MIT |
| `@testing-library/dom` | `^10.4.1` | MIT |
| `@testing-library/jest-dom` | `^6.9.1` | MIT |
| `@testing-library/react` | `^16.3.0` | MIT |
| `@types/node` | `^24.12.3` | MIT |
| `@types/qrcode` | `^1.5.6` | MIT |
| `@types/react` | `^19.2.14` | MIT |
| `@types/react-dom` | `^19.2.3` | MIT |
| `@vitejs/plugin-react` | `^6.0.1` | MIT |
| `@vitest/coverage-v8` | `^3.2.7` | MIT |
| `eslint` | `^10.3.0` | MIT |
| `eslint-plugin-jsx-a11y` | `^6.10.2` | MIT |
| `eslint-plugin-react-hooks` | `^7.1.1` | MIT |
| `eslint-plugin-react-refresh` | `^0.5.2` | MIT |
| `globals` | `^17.6.0` | MIT |
| `jsdom` | `^26.1.0` | MIT |
| `tailwindcss` | `^4.3.0` | MIT |
| `tw-animate-css` | `^1.4.0` | MIT |
| `typescript` | `~6.0.2` | Apache-2.0 |
| `typescript-eslint` | `^8.59.2` | MIT |
| `vite` | `^8.0.12` | MIT |
| `vitest` | `^3.2.4` | MIT |
| `@rolldown/binding-linux-x64-gnu` | `1.0.1` | MIT |
| `@rolldown/binding-linux-x64-musl` | `1.0.1` | MIT |

## 随仓库分发的第三方资产

### Font Awesome Free

`frontend/public/fontawesome/` 下的 `subset.css` 与 `webfonts/*.woff2` 来自
[Font Awesome Free](https://fontawesome.com/)，按 *Font Awesome Free License* 分发：

- Icons: CC BY 4.0
- Fonts: SIL OFL 1.1
- Code: MIT

完整许可文本见 <https://fontawesome.com/license/free>。分发时需保留署名（本文件即为该署名）。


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
