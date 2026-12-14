# Arquitectura de WAVE-cloud

[English](../../../architecture-overview.md) · [简体中文](../../zh-CN/docs/architecture-overview.md) · [繁體中文](../../zh-TW/docs/architecture-overview.md) · [日本語](../../ja/docs/architecture-overview.md) · [Français](../../fr/docs/architecture-overview.md) · **Español**

Este documento describe únicamente las responsabilidades de los componentes y los flujos de datos; la madurez actual y los riesgos se siguen de forma centralizada en [project-progress.md](project-progress.md).

## Puntos de entrada clave

| Ruta | Responsabilidad |
|---|---|
| `frontend/src/App.tsx` | Rutas del navegador y única fuente de verdad para los puntos de entrada de usuario |
| `frontend/src/api/` | Clientes REST, SSE y Socket.IO |
| `backend/app/main.py` | Aplicación FastAPI, middleware, enrutadores, lifespan y ASGI de Socket.IO |
| `backend/app/routers/` | Enrutadores compatibles con `/api` y `/api/v1` |
| `backend/app/services/` | Servicios de proyectos, almacenamiento, proveedores en la nube, entrenamiento, flujos de trabajo, Agent y despliegue |
| `backend/app/tasks/` | Training Agent y workers de sincronización de tareas en la nube |
| `backend/app/vela/` | Selección de Skills de WAVE Agent, LLM, políticas y protocolo MCP |
| `backend/app/services/agent_gateway.py` | Pasarela de herramientas fijas compartida por el Agent integrado y MCP externo |
| `services/auto-annotator/` | Microservicio independiente de autoanotación en GPU (Ultralytics YOLO), invocado por HTTP desde flujos de trabajo |
| `plugins/wave-agent/` | Fuente de publicación de complementos y Skills para Codex/Claude/MCP; el backend mantiene un espejo de ejecución validado |
| `tools/wave_train.py` | Ejecutor local de YOLO |
| `tools/wave_executor.py` | POC histórica desmontada de ejecución de comandos generales |

## Capas del sistema

```mermaid
flowchart TD
  UI["SPA de React"]
  API["FastAPI + Socket.IO"]
  DB[("Base de datos SQL")]
  Store["Archivos locales / OBS"]
  Exec["Flujos de trabajo / Training Agent / ONNX"]
  Cloud["AutoDL / ModelArts / PAI"]
  Device["POC de Ascend"]
  Annot["Auto-Annotator GPU"]

  UI -->|REST / SSE / Socket.IO| API
  API --> DB
  API --> Store
  API --> Exec
  API --> Cloud
  API --> Device
  Exec --> Annot
```

- Capa de presentación: proyectos, conjuntos de datos, anotación, flujos de trabajo, entrenamiento, modelos, despliegue, Marketplace, Agent y configuración.
- Capa de control: autenticación, permisos de espacio de trabajo y proyecto, estados de tareas, proveedores, propuestas y auditoría.
- Capa de persistencia: SQLAlchemy, SQLite/MySQL/PostgreSQL, archivos locales u OBS.
- Capa de ejecución: manejadores de flujos de trabajo, Training Agent, sincronización de tareas en la nube, ONNX Runtime y servicio de autoanotación en GPU.
- Sistemas externos: OAuth/OIDC, OBS, CodeArts, AutoDL, ModelArts, PAI y entornos de dispositivos.

Los clientes nuevos usan `/api/v1/*`; `/api/*` permanece como prefijo de compatibilidad. El modo producción rechaza SQLite, mientras que el almacenamiento compartido multiinstancia, las colas de tareas y la limitación de tasa distribuida aún deben resolverse en la capa de despliegue.

## Datos y entrenamiento

```mermaid
flowchart LR
  Data["Carga / Anotación / Versiones"] --> Export["Instantánea inmutable / COCO"]
  Export --> Job[TrainingJob]
  Job --> Local["Training Agent"]
  Job --> Provider["Proveedor en la nube"]
  Local --> Artifact["Registros / Métricas / Modelo"]
  Provider --> Artifact
```

- El almacenamiento de objetos y el acceso prefirmado se usan cuando OBS está configurado por completo; de lo contrario, se recurre a archivos locales.
- El Training Agent local reclama trabajos y ejecuta `wave_train.py`.
- Los proveedores en la nube unifican `submit`/`status`/`stop` mediante un registro; los workers de sincronización devuelven el estado del Job y los artefactos.
- La interfaz, TaskSpec, el comando ejecutado y los metadatos del artefacto deben usar exactamente la misma semántica de parámetros.

## Flujos de trabajo y modelos

```mermaid
flowchart LR
  Canvas["Lienzo de flujo de trabajo"] --> Saved[SavedWorkflow]
  Saved --> Validate["validate/run-step/run"]
  Validate --> Real["Manejadores reales"]
  Validate --> Sim["Manejadores simulados explícitos"]
```

El editor de flujos de trabajo y el motor de ejecución están separados. La generación de código de modelos cubre únicamente bloques lineales mapeables a `nn.Sequential`; nunca debe informarse que bloques desconocidos compilan correctamente como un DAG arbitrario.

## Agent

```mermaid
flowchart LR
  Builtin["/agent"] --> Router["Enrutador de conversación"]
  Router --> Chat["Chat contextual con LLM"]
  Router --> Runtime["Entorno de ejecución de Skills"]
  External["Codex / Claude / MCP"] --> MCP["/api/v1/mcp"]
  Runtime --> Gateway[AgentToolGateway]
  MCP --> Gateway
  Gateway --> Policy["scope / tenant / nivel"]
  Policy --> Services["Servicios de aplicación"]
```

Los Agents integrados y externos comparten Skills, la pasarela de herramientas, permisos, propuestas y auditoría. La ejecución de entrenamiento y despliegue debe superar la aprobación humana en la interfaz web. Véase [agent.md](agent.md) para más detalles.

## Despliegue y separación de ediciones

- WAVE-cloud: plano de control multiusuario, proveedores en la nube, Agent/MCP público y despliegue en servidor.
- WAVE-client: edición privada local en un repositorio separado; almacenamiento local fijo, cómputo local y acceso restringido a loopback.
- ONNX Serving: la canalización real actual es CPU Runtime en un solo nodo.
- Ascend 310: actualmente es una POC de dispositivo, aún no incorporada al ciclo de vida unificado de publicación.

Compartir código no significa que ambas ediciones compartan los mismos privilegios de ejecución ni los mismos límites de red.
