# Guía de contribución

[English](../../../CONTRIBUTING.md) · [简体中文](../zh-CN/CONTRIBUTING.md) · [繁體中文](../zh-TW/CONTRIBUTING.md) · [日本語](../ja/CONTRIBUTING.md) · [Français](../fr/CONTRIBUTING.md) · **Español**

La documentación principal del repositorio está predeterminada en inglés, con traducciones en 6 idiomas bajo `docs/i18n/`. Se agradecen los issues, pull requests y mejoras de documentación en inglés o chino.

## Antes de empezar

- Necesita **Docker** (para integración completa) o **Python 3.12** local (`.python-version`) + **Node.js 22** (`.nvmrc`).
- El frontend **usa únicamente npm** (`packageManager` en `frontend/package.json` está fijado a npm). No se aceptan archivos de bloqueo (lockfiles) de pnpm/Bun y están bloqueados por `.gitignore`.
- Las dependencias del backend se definen en `requirements.txt` / `requirements-dev.txt` en la raíz del repositorio; el archivo `pyproject.toml` de la raíz solo contiene la configuración de pytest y cobertura.

## Desarrollo local

```bash
# Desarrollo local completo (frontend http://127.0.0.1:5173, API http://127.0.0.1:5000)
cp .env.example .env
docker compose up --build

# Backend: ejecución local directa
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

# Frontend: ejecución local directa
cd frontend
npm ci
npm run dev
```

En Windows, utilice los scripts equivalentes como `./scripts/docker-dev.ps1 --build` y `./scripts/ci-local.ps1`.

## Comprobaciones previas al envío

```bash
# Comprobación local completa alineada con CI (pre-commit + pruebas de integración)
bash scripts/ci-local.sh        # Windows: .\scripts\ci-local.ps1

# Comprobaciones de un solo lado
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
cd frontend && npm run lint:ci && npm run test:ci && npm run build
```

`npm run lint:ci` ejecuta `tsc -b` (comprobación de tipos) antes de eslint; `npm run test:ci` es el comando de pruebas que realmente se ejecuta en CI. `npm run test:coverage` se ve afectado ocasionalmente por una condición de carrera en el proveedor v8 de vitest (véase [#193](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/issues/193)) y no se ejecuta en CI.

## Convenciones de commits

- **Conventional Commits**: `feat:`, `fix(scope):`, `ci(scope):`, `docs:`, `chore:`, `refactor:`. Use el nombre del módulo como scope (`detect`, `deploy`, `annotate`, ...).
- Mantenga cada PR enfocado en un único objetivo; divida los cambios grandes en commits revisables de forma independiente.
- Explique el **porqué** en los mensajes de commit, no solo qué cambió.
- Use su propia cuenta de GitHub como autor del commit y no suplante la identidad de otra persona; verifique `git config user.email` en máquinas compartidas.

## Pull requests

- Rama de destino: `dev` (integración diaria). `main` es la rama de lanzamiento y solo acepta fusiones revisadas desde `dev` o correcciones urgentes (hotfixes).
- Indique claramente: **Qué cambió / Por qué / Cómo se verificó**. Incluya los comandos reales y sus salidas en lugar de poner solo «pruebas superadas».
- Actualice las pruebas junto con los cambios de comportamiento; para cambios que afecten los límites de capacidad, actualice también `docs/project-progress.md` (la única fuente de verdad del estado del proyecto).
- Todas las comprobaciones obligatorias de CI deben estar en verde: Frontend, Backend, Docs, Repo hygiene y Secret scan.
- **No se requiere firma de CLA / DCO** para este proyecto.

## Idioma y textos de la interfaz de usuario

- Actualmente la interfaz **solo ofrece `zh-CN`**: tanto `lng` como `fallbackLng` en `frontend/src/i18n/index.ts` son `zh-CN`, y los recursos solo existen en `i18n/locales/zh-CN/*.json`.
- Coloque siempre los textos de interfaz nuevos o modificados en los archivos JSON del espacio de nombres correspondiente — **nunca escriba texto fijo en el código** de los componentes; no cambie los textos de la interfaz al inglés antes de añadir los recursos de idioma.
- Para ver la guía completa de incorporación para colaboradores externos (configuración del entorno, comandos de autocomprobación y flujo de PR), consulte [docs/getting-started.md](docs/getting-started.md).

## Convenciones de documentación

- Consulte el índice de documentación en [docs/README.md](docs/README.md).
- La documentación principal está predeterminada en inglés en las rutas canónicas, con traducciones bajo `docs/i18n/{zh-CN,zh-TW,ja,fr,es}/`. Mantenga alineadas las declaraciones de estado entre idiomas al actualizar la documentación principal.
- Las capacidades declaradas deben coincidir con las definiciones de `implementado` / `parcial` / `sin cerrar` en `docs/project-progress.md`: los adaptadores, vistas previas de configuración, éxitos simulados o pruebas de concepto (POC) puntuales no deben describirse como bucles cerrados listos para producción.
- Los enlaces relativos dentro del repositorio se validan con `python3 scripts/check_md_links.py` (el job Docs de CI).
- Nunca haga commit de credenciales reales, direcciones IP públicas reales, dominios personales, nombres reales de buckets ni nombres reales de miembros; utilice siempre marcadores de posición en los ejemplos.

## Seguridad

No abra un issue público para vulnerabilidades de seguridad — utilice los canales privados en [SECURITY.md](SECURITY.md).

## Contacto con los mantenedores

- **Espacio de trabajo del proyecto en Linear**: [https://linear.app/wave-cloud](https://linear.app/wave-cloud) — tablero del proyecto del equipo y canal de comunicación interna, **accesible solo para miembros del espacio de trabajo**.
- Quienes no sean miembros deben usar GitHub: utilice los formularios de issue correspondientes para funcionalidades y errores, y los canales privados en [SECURITY.md](SECURITY.md) para problemas de seguridad.
