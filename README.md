# acvp-cloud

Web 控制台：React（`frontend/`）+ FastAPI（`backend/`）。对接华为 IAM/OIDC、OBS、云数据库与 CodeArts 的扩展位已预留。

## 运行环境版本（仓库约定）

- **Python**：见根目录 [.python-version](.python-version)（与 CI 一致）；兼容范围见 [pyproject.toml](pyproject.toml) 中的 `requires-python`。
- **Node.js**：见根目录 [.nvmrc](.nvmrc)；`frontend/package.json` 中的 `engines.node` 与之对应。

## 快速开始

1. **后端**（默认 `http://127.0.0.1:5000`）

   ```bash
   cd backend
   python -m venv .venv
   .venv\Scripts\activate
   pip install -r ..\requirements.txt
   copy ..\.env.example ..\.env   # 可设置 HUAWEI_IAM_DEMO=true
   uvicorn app.main:app --reload --host 0.0.0.0 --port 5000
   ```

2. **前端**（联调：将根目录 `.env.local.example` 复制为 `.env.local`，并设置 `VITE_USE_MOCK=false`）

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

在浏览器中打开 Vite 提示的地址；登录页可使用「IAM 演示登录」（需后端 `HUAWEI_IAM_DEMO=true`），或先「注册」再使用账号密码登录。

## 运行测试

```bash
# 后端（pytest）
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

# 前端（Vitest + 构建）
cd frontend && npm ci && npm run test && npm run build
```

## 环境变量

- 模板与说明：[.env.example](.env.example)（含后端与前端 `VITE_*`；Vite 从仓库根目录读取 `.env*`）
- 开发默认：根目录 [.env.development](.env.development)；本地覆盖：根目录 `.env.local`（请勿提交）
