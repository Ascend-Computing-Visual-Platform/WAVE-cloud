# Primeros pasos para desarrolladores (colaboradores externos)

[English](../../../getting-started.md) · [简体中文](../../zh-CN/docs/getting-started.md) · [繁體中文](../../zh-TW/docs/getting-started.md) · [日本語](../../ja/docs/getting-started.md) · [Français](../../fr/docs/getting-started.md) · **Español**

Esta guía está dirigida a **colaboradores externos que visitan el repositorio por primera vez**: cómo poner en marcha el proyecto, cómo realizar cambios, qué comprobaciones deben superarse antes de enviar una contribución y errores comunes a evitar.
El objetivo es que pueda ponerlo en marcha y enviar un PR listo para revisión en menos de 30 minutos.

> Para variables de entorno detalladas y depuración de Training Agent, consulte [development-and-ci.md](development-and-ci.md) y [configuration.md](../../../configuration.md);
> para el estado actual del proyecto (qué funciona y qué es parcial), consulte [project-progress.md](project-progress.md).

## Estructura del repositorio

| Directorio | Contenido |
|---|---|
| `frontend/` | Consola en React + Vite + TypeScript (gestión de estado con Zustand, textos de UI mediante i18n) |
| `backend/` | Servicio FastAPI: autenticación, espacios de trabajo/proyectos, conjuntos de datos, API de entrenamiento y despliegue, Agent (`backend/app/vela/`) |
| `tools/` | Scripts auxiliares de entrenamiento, inferencia y despliegue. **Nota**: algunos scripts se suben de forma independiente a entornos de entrenamiento remotos y deben mantenerse autocontenidos (no importe módulos hermanos del mismo directorio) |
| `deploy/` · `k8s/` | Manifiestos y ejemplos de despliegue para Huawei Cloud / CCE |
| `packaging/wave-client/` | Empaquetado del cliente local (Docker + scripts de inicio/parada) |
| `docs/` | Documentación. Consulte [docs/README.md](README.md) para la separación entre documentación pública e interna |
| `scripts/` | Scripts de comprobación local y herramientas alineadas con CI |

## Requisitos previos

| Dependencia | Versión | Notas |
|---|---|---|
| Python | 3.12 (compatible con 3.11–3.13) | Véase `.python-version` y `pyproject.toml` |
| Node.js | 22 | Véase `.nvmrc`, coincidente con `engines.node` en `frontend/package.json` |
| uv | última | Utilizado por CI para instalar dependencias (`pip install uv`) |
| Docker | opcional | Para desarrollo completo con un solo comando; también puede iniciar frontend y backend por separado |
| git + clave SSH | — | Necesario para hacer push a este repositorio; véase [CONTRIBUTING.md](../CONTRIBUTING.md) |

## Puesta en marcha del proyecto

### A. Desarrollo con Docker en un solo comando (la opción más sencilla)

```bash
cp .env.example .env      # Reemplace al menos JWT_SECRET
docker compose up --build
```

| Servicio | URL |
|---|---|
| Frontend | http://127.0.0.1:5173 |
| API | http://127.0.0.1:5000 |

En Windows, use `./scripts/docker-dev.ps1 --build`; detenga los servicios con `docker compose down`.

### B. Procesos separados (más rápido al iterar sobre el código)

```bash
# Backend (las dependencias se instalan desde la raíz del repositorio)
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v          # Confirme primero que el entorno funciona

# Frontend
cd frontend
npm ci
npm run dev
```

## Instale primero los hooks locales

`pre-commit` y `black` **no** están en `requirements-dev.txt` y deben instalarse por separado (en consonancia con [development-and-ci.md](development-and-ci.md)):

```bash
pip install pre-commit
pre-commit install                      # Al hacer commit
pre-commit install --hook-type pre-push # Al hacer push (ejecuta ci-integration)
pre-commit run --all-files              # Ejecutar todo manualmente una vez
```

## Autocomprobaciones obligatorias previas al envío

Estos comandos constituyen la referencia exacta utilizada por CI. **Ejecútelos localmente antes de hacer push** para evitar un fallo tras todo el ciclo completo de CI:

```bash
# Comprobación local completa alineada con CI (pre-commit + pruebas de integración)
bash scripts/ci-local.sh                # Windows: .\scripts\ci-local.ps1

# O ejecute solo el lado que modificó
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
pre-commit run black --all-files        # O: uvx black==24.10.0 --check backend/ (CI usa 24.10.0)
cd frontend && npm run lint:ci && npm run test:ci && npm run build
python3 scripts/check_md_links.py       # Enlaces relativos de documentación en el repositorio
```

Errores frecuentes:

- **Distinto ancho de línea entre `black` y `flake8`**: `flake8` está configurado a 120 columnas, mientras que CI también ejecuta `black==24.10.0 --check` (88 columnas de forma predeterminada). Ambos deben pasar, y `black` decide cómo se dividen las líneas largas — pasar solo uno no garantiza que CI pase. `black` se obtiene mediante `pre-commit` o instalación independiente, no en `requirements-dev.txt`.
- **`npm run test:coverage` no forma parte de la ruta de CI**: puede fallar de forma intermitente por una condición de carrera en el proveedor v8 de vitest (véase el issue #193); CI ejecuta `test:ci`.
- **Las pruebas del backend son lentas** (~20 minutos en 4 núcleos): al cambiar dependencias o versiones de frameworks, ejecute primero un subconjunto filtrado por palabra clave para obtener señal rápida y luego ejecute toda la suite como puerta final; `-n auto --dist worksteal` coincide con la fragmentación (sharding) de CI.
- Una vez instalado, `pre-commit` se ejecuta automáticamente en cada commit/push; `scripts/ci-local.sh` es el equivalente manual.

## Flujo de PR

1. **Todos los PRs deben apuntar a `dev`**. `main` es la rama de producción; no se aceptan PRs directos ni pushes forzados a `main`.
2. Use Conventional Commits (`fix(detect):`, `ci(deploy):`, `docs:`, ...), empleando el nombre del módulo como scope.
3. Puertas de CI: Frontend, Backend, Docs (enlaces relativos), Secret scan (solo commits añadidos por la rama), Repo hygiene (hooks de higiene de archivos) y Dependency audit (informativo, no bloqueante).
4. **Se requiere al menos una revisión.** Que las comprobaciones estén en verde no equivale a una aprobación; si se solicitó una revisión y no llegó a ejecutarse (por ejemplo, por agotamiento de cuota de un bot), espere a que se complete la revisión antes de fusionar.
5. Para su primera contribución, considere abrir primero un issue para describir su intención y evitar que se rechacen cambios grandes.

## Alcance del soporte de idiomas de la interfaz

**Actualmente solo se admite `zh-CN`** — esto es un hecho de configuración, no una suposición:

- En `frontend/src/i18n/index.ts`, tanto `lng` como `fallbackLng` son `zh-CN`, y `resources` registra únicamente `zh-CN`;
- Los recursos de cadenas residen en `frontend/src/i18n/locales/zh-CN/*.json` (10 espacios de nombres: `common` / `nav` / `workspace` / `workflows` / `agent` / `projects` / `auth` / `deploy` / `models` / `trainStudio`).

Requisitos para los colaboradores:

- **Coloque siempre las cadenas de interfaz nuevas o actualizadas en el JSON del espacio de nombres correspondiente** — nunca incluya cadenas fijas en el código de los componentes;
- No cambie las cadenas de la interfaz al inglés ni a otro idioma antes de añadir los recursos de idioma correspondientes;
- Para añadir un nuevo idioma de interfaz: agregue un directorio `i18n/locales/<lng>/`, regístrelo en `index.ts` y añada una entrada en el selector de idioma — abra primero un issue para alinear el alcance.

## Dependencias opcionales y licencias

- La instalación predeterminada (`requirements.txt`) está limpia bajo **Apache-2.0**.
- **El entrenamiento y la inferencia YOLO dependen de `ultralytics`, que se distribuye bajo AGPL-3.0** y, por lo tanto, **se excluye de la instalación predeterminada**. Instálelo explícitamente cuando sea necesario mediante `pip install -r requirements-yolo.txt`; instalarlo y usarlo implica aceptar AGPL-3.0 (para `ultralytics` en sí y cualquier obra combinada que distribuya o proporcione como servicio en red). Cuando falta la dependencia, el código ofrece un mensaje de error accionable en lugar de lanzar un `ImportError` no controlado.
- Las licencias de dependencias de terceros y los requisitos de atribución se encuentran en [THIRD-PARTY-NOTICES.md](../../../../THIRD-PARTY-NOTICES.md).

## Seguridad y canales de comunicación

- **Vulnerabilidades: no abra un issue público** — utilice los canales privados en [SECURITY.md](../SECURITY.md).
- Preguntas generales y sugerencias: utilice las plantillas de issue del repositorio; busque primero si ya existen issues similares.
- Los cambios en la lista de permitidos de herramientas del Agent, las aprobaciones de propuestas y los límites de MCP son sensibles a la seguridad — explique la motivación en la descripción de su PR.
