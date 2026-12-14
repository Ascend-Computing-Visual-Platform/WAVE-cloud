# WAVE Agent

[English](../../../agent.md) · [简体中文](../../zh-CN/docs/agent.md) · [繁體中文](../../zh-TW/docs/agent.md) · [日本語](../../ja/docs/agent.md) · [Français](../../fr/docs/agent.md) · **Español**

WAVE expone un único Agent de producto orientado al usuario. El nombre del paquete Python `vela` es un nombre de implementación interna; `/copilot` y las API anteriores se conservan únicamente por compatibilidad de migración.

## Dos puntos de entrada, un límite de ejecución

```mermaid
flowchart LR
  Builtin["WAVE /agent"] --> Router["Enrutador de conversación"]
  Router --> Chat["Chat contextual con LLM"]
  Router --> Runtime["Entorno de ejecución de Skills"]
  External["Codex / Claude / MCP"] --> MCP["/api/v1/mcp"]
  Runtime --> Gateway[AgentToolGateway]
  MCP --> Gateway
  Gateway --> Policy["Usuario / Espacio de trabajo / Proyecto / scope / nivel"]
  Policy --> Services["Servicios de aplicación"]
```

- Fuente de publicación de Skills: `plugins/wave-agent/skills/*/SKILL.md`; el espejo del backend reside en `backend/app/plugins/wave-agent/skills`, y la validación del complemento exige que ambos lados coincidan archivo por archivo.
- Ruta integrada: `backend/app/vela/runtime.py`.
- Ruta externa: Streamable HTTP MCP + PAT vinculado al espacio de trabajo.
- Ambas rutas invocan únicamente `backend/app/services/agent_gateway.py`, sin acceso directo a la base de datos ni acceso a un ejecutor genérico.

## Skills actuales

| Skill | Resultado y límite |
|---|---|
| `wave-build-workflow` | Pregunta por las variables clave que afectan al DAG y genera un flujo de trabajo validado y editable marcado como `draft`; nunca ejecuta código generado arbitrario |
| `wave-project-overview` | Resume el proyecto, datos, versiones, entrenamiento, modelos y despliegues preservando la procedencia `real`/`simulation`/`poc`/`placeholder` |
| `wave-dataset-audit` | Calcula anotaciones verificables, clases, divisiones, etiquetas vacías y cajas anómalas a partir de los datos existentes; las métricas no demostrables se reportan como `not measured` |
| `wave-train-yolo` | Valida la versión inmutable, las divisiones, las cajas válidas, el proveedor/SKU/saldo y los parámetros para emitir una propuesta de nivel 2; no crea recursos antes de la aprobación |
| `wave-monitor-training` | Lee los estados de WAVE y del proveedor por separado, devolviendo un fragmento final de registros acotado bajo demanda |
| `wave-publish-onnx` | Acepta únicamente modelos accesibles para el proyecto actual que puedan cargarse realmente en CPU ONNX Runtime de producción, generando una propuesta de nivel 2 |

El `$skill-name` explícito tiene prioridad; de lo contrario, un LLM configurado selecciona una Skill solo con alta confianza.
Los saludos, las preguntas generales sobre visión por computadora, las consultas de capacidades y las solicitudes ambiguas pasan a una conversación natural con el contexto reciente de la sesión; cuando la intención no es clara, primero hace una pregunta útil de aclaración sin exigir al usuario memorizar nombres de Skills.
La conversación natural nunca invoca herramientas ni afirma haber leído o modificado un proyecto. Cuando no hay ningún LLM disponible, devuelve una explicación determinista amigable; las solicitudes explícitas de plataforma aún pueden recurrir a un enrutamiento limitado basado en reglas bilingües (chino e inglés).

## Superficie de herramientas fijas

Actualmente hay **16** herramientas de esquema fijo:

- Proyectos: `projects_list`, `projects_get`, `project_overview`, `workflow_create`
- Datos: `datasets_list`, `datasets_get`, `dataset_audit`, `versions_list`
- Entrenamiento: `training_prepare`, `training_status`, `training_logs`
- Modelos / Despliegue: `models_list`, `models_get`, `deployment_prepare`, `deployment_status`
- Consulta de aprobaciones: `proposals_get`

No existen herramientas para aprobación de propuestas, shell, Python arbitrario, Docker, Executor genérico ni lectura de secretos. Las salidas de listas, registros y auditorías tienen longitud acotada y se censuran de forma recursiva.
Las herramientas de solo lectura se marcan como de solo lectura, idempotentes y no destructivas mediante anotaciones estándar de MCP; las herramientas que crean borradores o propuestas se marcan explícitamente como operaciones de escritura para que los clientes puedan seguir pidiendo confirmación.

## API, PAT y LLM

| Ruta | Propósito |
|---|---|
| `/api/v1/agent/status` | Estado seguro para el público |
| `/api/v1/agent/llm/status` | Integridad de la configuración; no demuestra conectividad en vivo |
| `/api/v1/agent/llm/test` | Envía una solicitud de prueba real al proveedor/modelo seleccionado |
| `/api/v1/agent/sessions*` | Sesiones, mensajes, SSE, historial y aprobaciones |
| `/api/v1/agent/tokens*` | Creación, rotación, revocación y caducidad de PAT |
| `/api/v1/mcp` | Streamable HTTP MCP |

Los PAT en texto plano se muestran una sola vez; la base de datos almacena únicamente el resumen criptográfico (digest), el prefijo, los scopes, la fecha de caducidad y el estado de revocación. Scopes disponibles: `agent:read`, `agent:write`, `training:read`, `training:create`, `deployment:read`, `deployment:create`; cualquier scope `create` requiere además `agent:write`.

DeepSeek, Pangu y los proveedores compatibles con OpenAI utilizan configuraciones de backend aisladas. `status` indica solo que los campos obligatorios están presentes; se requiere `test` o una sesión real como prueba de conectividad. El respaldo determinista nunca omite permisos, validación de parámetros ni aprobaciones.

## Riesgo y aprobación

| Nivel | Ejemplos | Comportamiento |
|---|---|---|
| 0 | Consultar proyectos, conjuntos de datos, trabajos y modelos | Lee directamente tras verificar permisos y registra la traza |
| 1 | Escrituras sin costo como crear un borrador editable de flujo de trabajo | Requiere solicitud explícita, scope de escritura y auditoría |
| 2 | Crear servicios de entrenamiento, cómputo o despliegue | Emite únicamente una propuesta exacta; se ejecuta de forma idempotente tras la aprobación humana en la interfaz web |
| 3 | Liberar cómputo, eliminar servicios, rotar claves | Actualmente no se expone a Agent/MCP |

Las propuestas calculan el hash de los parámetros canonizados y el ámbito, y el estado de ejecución se reclama de forma atómica en la base de datos. Las aprobaciones duplicadas devuelven el resultado almacenado en lugar de crear recursos duplicados; las claves API de despliegue en texto plano solo aparecen en el resultado inicial de ejecución. Las pruebas con Fake Provider verifican únicamente el plano de control y el protocolo de idempotencia, nunca entrenamiento real en la nube de pago.

## No confunda los tres «Agents»

| Componente | Rol actual |
|---|---|
| WAVE Agent | Lenguaje natural, Skills, herramientas fijas, propuestas y presentación de resultados |
| Training Agent | Reclama un `TrainingJob` existente, ejecuta el runner y reporta el estado |
| Executor | POC histórica desmontada de ejecución de comandos arbitrarios; la identidad de dispositivo, la cola, la lista de permitidos y el sandbox siguen sin cerrar |

Executor debe permanecer deshabilitado — y nunca debe conectarse a Skills ni a MCP — hasta que se completen las credenciales efímeras de dispositivo, las concesiones duraderas de comandos, la protección contra repetición, la firma/listas de permitidos de comandos, el aislamiento en contenedores, las cuotas de recursos y la auditoría completa.

## Verificación

```powershell
Set-Location backend
python -m pytest tests/test_vela_skills.py tests/test_agent_gateway.py tests/test_wave_agent_e2e.py tests/test_wave_mcp.py -q
Pop-Location
python plugins/wave-agent/scripts/validate_plugin.py
```
