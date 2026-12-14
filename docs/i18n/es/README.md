# WAVE-cloud

[English](../../../README.md) · [简体中文](../zh-CN/README.md) · [繁體中文](../zh-TW/README.md) · [日本語](../ja/README.md) · [Français](../fr/README.md) · **Español**

[Índice de documentación](docs/README.md) · [Primeros pasos](docs/getting-started.md) · [Guía de contribución](CONTRIBUTING.md) · [Política de seguridad](SECURITY.md) · [Tablero del proyecto (Linear)](https://linear.app/wave-cloud)

[![CI](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml/badge.svg)](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml)

Monorepo de consola web para WAVE: un espacio de trabajo integral de IA visual que abarca conjuntos de datos y anotación, edición de flujos de trabajo, entrenamiento en cómputo local y en la nube, servicio de modelos, un mercado de cómputo y recursos, y un agente de IA controlado por aprobación humana: React 19 + TypeScript + Vite (`frontend/`) y FastAPI + SQLAlchemy (`backend/`). AutoDL, Huawei ModelArts y CPU ONNX Runtime local cuentan con bucles reales de extremo a extremo, mientras que Aliyun PAI, una cola de tareas fiable, la facturación de plataforma y el endurecimiento para producción siguen sin cerrar.

- **Índice de documentación**: [docs/README.md](docs/README.md)
- **Primeros pasos (colaboradores)**: [docs/getting-started.md](docs/getting-started.md)
- **Progreso actual y bloqueos de producción**: [docs/project-progress.md](docs/project-progress.md)
- **Arquitectura del sistema**: [docs/architecture-overview.md](docs/architecture-overview.md)
- **WAVE Agent**: [docs/agent.md](docs/agent.md)
- **Cliente HarmonyOS**: [Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)
- **Desarrollo, pruebas y CI**: [docs/development-and-ci.md](docs/development-and-ci.md)

> **Estado: prelanzamiento.** La siguiente tabla establece el límite honesto de capacidades de la rama `main` actual. Distingue intencionadamente entre *implementado*, *parcial* y *sin cerrar*: que exista una página, que exista una API, que tenga éxito un simulacro (mock), una prueba de concepto (POC) puntual y un bucle de nivel productivo son cinco cosas distintas. [docs/project-progress.md](docs/project-progress.md) es la única fuente de verdad y puede contener más detalles que esta tabla resumen.

## Qué funciona hoy

| Área | Estado | Realidad y límites |
|---|---|---|
| Inicio de sesión, espacio de trabajo, miembros, roles, papelera | implementado | Puntos de entrada front-end/back-end, permisos y persistencia conectados |
| Proyectos, conjuntos de datos, anotación de cajas delimitadoras, versiones, análisis, exportación COCO | implementado | El bucle principal de datos funciona; el linaje de datos a gran escala y el almacenamiento distribuido están fuera del alcance actual |
| Páginas de entrenamiento y lienzo de arquitectura | plano de control | Se pueden crear tareas y configurar arquitecturas; aún falta completar el mapeo de parámetros TaskSpec por ejecutor |
| Editor de flujos de trabajo: validación, paso único y ejecución | parcial | Existen manejadores reales para COCO, entrenamiento y exportación de modelos; otros bloques siguen siendo manejadores simulados explícitos; el DSL solo admite un subconjunto lineal de `nn.Sequential` |
| Asistente de flujos de trabajo por escenario | implementado (borradores) | Pregunta por las variables que afectan al DAG y genera un borrador validado y editable |
| Biblioteca de modelos / Marketplace | MVP | Existen flujos básicos de exploración, carga y comunidad; no es un mercado comercial completo |
| WAVE Agent (`/agent`) | parcial | Herramientas de esquema fijo, Skills, PAT, MCP, propuestas, aprobación humana y ejecución idempotente están listos; la disponibilidad real de DeepSeek/Pangu depende de su configuración |
| Agente de entrenamiento local (Training Agent) | parcial | Toma trabajos en estado `queued`, ejecuta `tools/wave_train.py` e informa registros/métricas/estado terminal; faltan cola fiable, recuperación ante cancelación y coordinación multi-worker |
| AutoDL | bucle cerrado real | Verificado: saldo, creación, entrenamiento, estado, artefacto, apagado/liberación |
| Huawei ModelArts | bucle cerrado real | Verificado: creación, estado/registros, detención, artefacto en OBS y saldo en BSS |
| Aliyun PAI | **sin cerrar** | Existen el adaptador y la configuración; aún no hay validación real de extremo a extremo con cuenta |
| Mercado de cómputo y precios | parcial | El ciclo de vida de proveedores y una billetera real funcionan parcialmente; los SKU, el inventario y los precios de referencia aún incluyen catálogos locales |
| Servicio en línea ONNX | bucle en un solo nodo | Servicio persistente, claves API de un solo uso, CPU ONNX Runtime e inferencia real de imágenes; no es de alta disponibilidad, ni multiinstancia, ni GPU, ni Ascend Serving |
| Despliegue e inferencia genéricos | **sin cerrar** | Quedan rutas de marcadores de posición/resultados fijos; no debe confundirse con el servicio ONNX real |
| Ascend 310 | parcial | Ocho clases de modelos/algoritmos tienen POC en dispositivo; aún no están integradas en un ciclo de vida unificado de tareas, publicación, reversión y monitoreo |
| Executor | **sin cerrar** | Una POC histórica de ejecución de comandos arbitrarios desmontada deliberadamente; las credenciales de dispositivo, la cola, la lista de permitidos y el entorno aislado (sandbox) están incompletos |
| Pagos, suscripciones y conciliación | **sin cerrar** | Solo existen esquemas y stubs |

Las afirmaciones sobre nube y costos tienen el mismo límite: AutoDL y ModelArts significan «bucle mínimo real de entrenamiento verificado», nunca «planificador multinube de nivel productivo». Los precios de referencia y los saldos simulados deben etiquetarse siempre como tales, y los secretos de la nube nunca deben persistirse en el navegador, en TaskSpec, en el chat, en cargas útiles de base de datos ni en registros.

## Entorno de ejecución

- **Python**: [.python-version](../../../.python-version); rango compatible en [pyproject.toml](../../../pyproject.toml).
- **Node.js**: [.nvmrc](../../../.nvmrc), coincidente con `engines.node` en `frontend/package.json`.

## Inicio rápido (Docker)

```bash
cp .env.example .env
docker compose up --build
```

| Servicio | URL |
|---|---|
| Frontend | `http://127.0.0.1:5173` |
| API | `http://127.0.0.1:5000` |

Scripts auxiliares para Windows y Linux/macOS:

```powershell
./scripts/docker-dev.ps1 --build
```

```bash
./scripts/docker-dev.sh --build
```

Detener los contenedores:

```bash
docker compose down
```

Consulte [docs/deploy-network.md](../../deploy-network.md) para acceso remoto, puertos y reglas de firewall, y [docs/configuration.md](../../configuration.md) para variables de entorno, proveedores en la nube y salvaguardas de producción.

## Desarrollo local y pruebas

Requisitos: Node.js 22 ([.nvmrc](../../../.nvmrc)) y Python 3.12 ([.python-version](../../../.python-version)). **El frontend utiliza exclusivamente npm.**

```bash
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

cd ../frontend
npm ci
npm run test
npm run build
```

Los scripts locales alineados con CI se encuentran en `scripts/ci-local.*` y `scripts/ci-integration.*` (`bash scripts/ci-local.sh` o `.\scripts\ci-local.ps1`); todas las convenciones están documentadas en [docs/development-and-ci.md](docs/development-and-ci.md).

¿Es su primera contribución? Comience por [docs/getting-started.md](docs/getting-started.md) para ver la configuración, las autocomprobaciones locales, el flujo de PR y el alcance del idioma de la interfaz.

## Estructura del repositorio

```
frontend/   SPA en React 19 + TypeScript (Vite, Tailwind, Zustand, lienzo xyflow)
backend/    Aplicación FastAPI: enrutadores, servicios, proveedores de cómputo, entorno de ejecución del agente (app/vela), tareas
services/   Servicios complementarios (servicio de inferencia de autoanotación)
plugins/    wave-agent: Skills y manifiestos de complemento del agente
deploy/     Compose de producción, nginx, systemd y plantillas en la nube
k8s/        Manifiestos de Kubernetes usados para el entorno de pruebas CCE/SWR
tools/      Scripts auxiliares de dispositivo y nube (Ascend, AutoDL, ModelArts, Aliyun)
docs/       Documentación de arquitectura, agente, configuración, despliegue y capacidades
scripts/    CI local, respaldo de base de datos y asistentes de entorno de desarrollo
```

## Documentación

Comience en [docs/README.md](docs/README.md). Los cuatro documentos principales que debe leer primero son el límite de capacidades ([docs/project-progress.md](docs/project-progress.md)), la arquitectura del sistema ([docs/architecture-overview.md](docs/architecture-overview.md)), los límites del agente ([docs/agent.md](docs/agent.md)) y el contrato de desarrollo y CI ([docs/development-and-ci.md](docs/development-and-ci.md)).

## Licencia

Este proyecto se publica bajo la licencia **Apache-2.0**; el texto completo está en [LICENSE](../../../LICENSE). Copyright © 2026 The WAVE-cloud Authors.

Las licencias de terceros y los requisitos de atribución se enumeran en [THIRD-PARTY-NOTICES.md](../../../THIRD-PARTY-NOTICES.md). Conviene destacar una salvedad importante:

- `ultralytics` (entrenamiento e inferencia YOLO) se distribuye bajo **AGPL-3.0** y **no está incluido en la instalación predeterminada**. Instálelo explícitamente cuando sea necesario mediante `pip install -r requirements-yolo.txt`. Instalarlo y utilizarlo implica aceptar la licencia AGPL-3.0 para `ultralytics` en sí y para cualquier obra combinada que distribuya o proporcione a través de una red. La instalación predeterminada (`pip install -r requirements.txt`) no contiene componentes AGPL, por lo que un despliegue predeterminado sigue siendo compatible con la licencia Apache-2.0 de este repositorio.

## Seguridad y contribuciones

- Informe las vulnerabilidades de seguridad de forma privada a través de [SECURITY.md](SECURITY.md) — nunca en un issue público.
- Configuración de desarrollo, convenciones de commits y expectativas de PR: [CONTRIBUTING.md](CONTRIBUTING.md).
- Este proyecto sigue el [Código de Conducta del Colaborador (Contributor Covenant)](CODE_OF_CONDUCT.md).

## Idiomas

Los puntos de entrada del repositorio y la documentación principal están predeterminados en **inglés**, con traducciones sincronizadas en chino simplificado, chino tradicional, japonés, francés y español bajo `docs/i18n/`. La documentación técnica especializada bajo `docs/` permanece por ahora en chino simplificado. La interfaz web actualmente solo distribuye la configuración regional `zh-CN`. Se agradecen los issues y pull requests en inglés o chino.
