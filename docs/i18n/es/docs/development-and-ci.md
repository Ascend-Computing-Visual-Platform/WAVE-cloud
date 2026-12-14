# Desarrollo y CI

[English](../../../development-and-ci.md) · [简体中文](../../zh-CN/docs/development-and-ci.md) · [繁體中文](../../zh-TW/docs/development-and-ci.md) · [日本語](../../ja/docs/development-and-ci.md) · [Français](../../fr/docs/development-and-ci.md) · **Español**

Este documento explica el inicio local y con Docker, los comandos de prueba y el **comportamiento real actual** de `.github/workflows/ci.yml`. Véase [configuration.md](../../../configuration.md) para las variables de entorno y [production-readiness.md](../../../production-readiness.md) para las puertas de producción.

## Entorno de ejecución

| Componente | Convención |
|---|---|
| Python | `.python-version` (3.12); `pyproject.toml` requiere `>=3.11,<3.14` |
| Node.js | `.nvmrc` / GitHub Actions usa 22.x |
| Dependencias de Python | `requirements.txt`, `requirements-dev.txt` |
| Dependencias del frontend | `frontend/package.json`, `frontend/package-lock.json` |

## Desarrollo con Docker

```bash
cp .env.example .env
# Edite .env; reemplace al menos JWT_SECRET

docker compose up --build
# En segundo plano: docker compose up --build -d
# Detener:          docker compose down
```

| Servicio | URL |
|---|---|
| Frontend | `http://127.0.0.1:5173` |
| Comprobación de estado del backend | `http://127.0.0.1:5000/health` |

Véase [deploy-network.md](../../../deploy-network.md) para acceso remoto y configuración de firewall.

## Desarrollo local

### Backend

```bash
python -m venv backend/.venv
# Windows: backend\.venv\Scripts\activate
source backend/.venv/bin/activate
pip install -r requirements.txt
cd backend
python -m alembic upgrade head
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

Debe usar `app.main:asgi_app` para incluir Socket.IO; `app.main:app` solo sirve REST.

### Frontend

```bash
cd frontend
npm ci
npm run dev
```

Vite lee `.env*` desde la raíz del repositorio y el proxy de desarrollo apunta por defecto a `http://127.0.0.1:5000`.

## Depuración de Training Agent

Actualmente se conservan dos modos en el repositorio:

| Modo | Propósito | ¿Ejecuta el runner real? |
|---|---|---|
| `backend/scripts/agent_ingest_demo.py` | Verifica únicamente el protocolo de reclamo, registros, métricas y finalización | No, envía métricas de demostración |
| `backend/app/tasks/training_agent_worker.py` | Worker local opcional iniciado dentro del lifespan del backend | Sí, inicia `tools/wave_train.py` |

Ejecutar el worker real requiere configurar ambos valores:

```dotenv
JOB_AGENT_SECRET=replace-me
WAVE_TRAINING_AGENT_ENABLED=true
```

Esto resulta adecuado para entornos controlados de desarrollo de un solo proceso. Cuando Gunicorn en producción ejecuta múltiples workers web, cada proceso worker ejecuta lifespan — no despliegue múltiples Training Agents de esta manera antes de introducir una cola independiente o un bloqueo distribuido.

Demostración del protocolo:

```bash
python backend/scripts/agent_ingest_demo.py --steps 5
python backend/scripts/agent_ingest_demo.py --steps 5 --fail-at 3
```

## Pruebas y comprobaciones

### Frontend

```bash
cd frontend
npm ci --ignore-scripts
npm run lint:ci
npm run test:ci
npm run build
```

### Backend

```bash
pip install -r requirements-dev.txt
flake8 backend/ --config backend/.flake8
cd backend
pytest tests/ -n auto --dist worksteal -q --tb=short
```

La ejecución local requiere `pytest-xdist`, proporcionado por `requirements-dev.txt`.

### Scripts de integración local

| Script | Propósito |
|---|---|
| `scripts/ci-local.ps1` | Comprobaciones locales completas en Windows |
| `scripts/ci-local.sh` | Comprobaciones locales completas en Unix |
| `scripts/ci-integration.sh` | Comprobación de integración que ejecuta test/build del frontend + pytest del backend |

Estos scripts sirven para autocomprobaciones previas al commit, pero **no son un espejo línea por línea de los jobs actuales de GitHub Actions**; `.github/workflows/ci.yml` es la fuente de verdad para los comandos exactos de CI.

## Comportamiento real de GitHub Actions

Disparadores: `pull_request` o `push` hacia `dev` y `main`. Las nuevas ejecuciones sobre la misma referencia cancelan ejecuciones anteriores en curso.

Actualmente todos los jobs se ejecutan de forma incondicional y **sin filtrado por rutas**:

| Job | Se ejecuta siempre | Pasos reales |
|---|---|---|
| `frontend` | Sí | Node 22 → `npm ci --ignore-scripts` → `lint:ci` → `test:ci` → `build` |
| `backend` | Sí | Archivo de versión de Python → instalar `uv`/dependencias dev → Flake8 → `black==24.10.0 --check` → `pytest -n auto --dist worksteal` |
| `docs` | Sí | `python3 scripts/check_md_links.py` |
| `secrets` | Sí | Escaneo `gitleaks` en los commits añadidos por la rama |
| `hygiene` | Sí | Hooks `pre-commit` de higiene de archivos |
| `dependencies` | Sí (informativo) | `npm audit --omit=dev` + `pip-audit -r requirements.txt` |

Por lo tanto, modificar únicamente `docs/**` sigue ejecutando los jobs de frontend y backend. El repositorio **ya no** dispone de los jobs heredados `changes` o `backend-test` descritos en documentación antigua, ni de omisión automática cuando solo cambian documentos.

## pre-commit

`.pre-commit-config.yaml` es la configuración de hooks locales (CI solo ejecuta sus hooks de higiene de archivos en el job `hygiene`):

```bash
pip install pre-commit
pre-commit install
pre-commit install --hook-type pre-push
pre-commit run --all-files
```

Los hooks principales incluyen comprobaciones de higiene de archivos, Black, Flake8, ESLint del frontend, pruebas del frontend y `ci-integration` en la etapa `pre-push`. Al modificar CI, decida explícitamente si también deben actualizarse los hooks locales en lugar de asumir paridad automática.

## Imagen de producción

```bash
docker build -f deploy/Dockerfile -t wave-cloud:latest .
docker compose -f deploy/docker-compose.prod.yml up -d
```

La imagen de producción actual ejecuta Gunicorn + 4 workers de Uvicorn. Antes de desplegar, debe:

- Establecer `WAVE_PRODUCTION=true`;
- Usar un secreto JWT distinto del predeterminado, CORS sin comodín y una base de datos distinta de SQLite;
- Configurar un dominio Nginx real y certificados TLS;
- Resolver la limitación de tasa en proceso y las tareas en segundo plano que se inician por cada worker web.

Véase [production-readiness.md](../../../production-readiness.md) para la lista de verificación completa.

## Pruebas dirigidas de Copilot

```bash
python -m pytest backend/tests/test_copilot_api.py backend/tests/test_copilot_intent.py backend/tests/test_copilot_llm.py backend/tests/test_copilot_tools.py -v
```

Véase [backend.md](../../../backend.md) (`/api/copilot`) para funcionalidades y configuración.
