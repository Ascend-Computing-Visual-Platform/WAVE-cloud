# Documentación de WAVE-cloud

[English](../../../README.md) · [简体中文](../../zh-CN/docs/README.md) · [繁體中文](../../zh-TW/docs/README.md) · [日本語](../../ja/docs/README.md) · [Français](../../fr/docs/README.md) · **Español**

Las declaraciones de estado se basan en el código en **`main` (la rama de producción)**. Los cambios aún no publicados en `dev` no se reflejan en las afirmaciones de estado: antes de asumir que una capacidad funciona hoy, verifique si ya ha llegado a `main` (la alineación de ramas se sigue en #181). El código, las pruebas, la verificación real con proveedores o dispositivos y los artefactos reproducibles tienen prioridad sobre las afirmaciones escritas.

> **Idiomas de la documentación**: Los puntos de entrada principales y los documentos de referencia están predeterminados en **inglés** en las rutas canónicas, con traducciones en chino simplificado, chino tradicional, japonés, francés y español bajo `docs/i18n/`. Los documentos temáticos técnicos especializados en `docs/` están redactados actualmente en chino simplificado.

## Lea primero estos cuatro documentos

| Documento | Responsabilidad única |
|---|---|
| [project-progress.md](project-progress.md) | Capacidades implementadas, parciales y sin cerrar, además de bloqueos de producción |
| [architecture-overview.md](architecture-overview.md) | Componentes del sistema, responsabilidades de módulos y flujos de datos clave |
| [agent.md](agent.md) | WAVE Agent, Skills, MCP, aprobaciones, seguridad y límites de Executor |
| [development-and-ci.md](development-and-ci.md) | Desarrollo local, pruebas, CI y puntos de entrada de despliegue |

Los nuevos colaboradores también deben leer [getting-started.md](getting-started.md).

## Documentación temática

*(Redactada actualmente en chino simplificado.)*

| Dominio | Documentos |
|---|---|
| Frontend y Backend | [frontend.md](../../../frontend.md), [backend.md](../../../backend.md), [ui.md](../../../ui.md), [mobile-guide.md](../../../mobile-guide.md) |
| Cliente nativo | [Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app) (proyecto HarmonyOS y documentación de verificación) |
| Entrenamiento y servicio | [train-studio.md](../../../train-studio.md), [model-serving.md](../../../model-serving.md), [Planes de implementación de seis demostraciones interdisciplinarias](../../../cross-disciplinary-6-demo-plan.md) |
| Nube e integraciones | [cloud-compute-integration.md](../../../cloud-compute-integration.md), [modelarts-live-operations.md](../../../modelarts-live-operations.md), [backend-b-cloud.md](../../../backend-b-cloud.md), [integrations.md](../../../integrations.md) |
| Configuración y red | [configuration.md](../../../configuration.md), [storage-file-structure.md](../../../storage-file-structure.md), [deploy-network.md](../../../deploy-network.md), [cloudflare-tunnel-demo.md](../../../cloudflare-tunnel-demo.md), [production-readiness.md](../../../production-readiness.md) |
| Despliegue web en Huawei Cloud | [huawei-cloud-web-deployment.md](../../../huawei-cloud-web-deployment.md) |
| Backend de revisión de AppGallery | [release/production-backend-readiness.md](../../../release/production-backend-readiness.md), [release/account-deletion-operations.md](../../../release/account-deletion-operations.md) |
| Entrega del entorno de pruebas CCE / SWR | [cce-swr-deploy-guide.md](../../../cce-swr-deploy-guide.md) |
| Otras funciones del producto | [marketplace-community.md](../../../marketplace-community.md), [tenant-tiers.md](../../../tenant-tiers.md) |
| Archivo del proyecto | [project-description.md](../../../project-description.md) (descripción completa del proyecto), [built-from-scratch.md](../../../built-from-scratch.md) (registro de construcción desde cero y manual de reconstrucción) |
| Evidencia de ingeniería | [ascend-310-vision-8-models.md](../../../ascend-310-vision-8-models.md), [workflows-block-source-index.md](../../../workflows-block-source-index.md), [members.md](../../../members.md) |

## Definiciones de estado

| Estado | Criterio |
|---|---|
| Implementado | Existen el punto de entrada de usuario y la cadena de ejecución real, respaldados por pruebas, solicitudes reales o evidencia en artefactos |
| Parcial | El plano de control o una ruta parcial funciona, pero aún existen brechas de simulación, configuración, fiabilidad o verificación |
| Sin cerrar | Solo diseño o marcador de posición, o bien los enlaces críticos de ejecución, seguridad o persistencia no son utilizables |

Que exista una página, que exista una API, un éxito simulado, una POC puntual, un bucle cerrado real y la preparación para producción deben evaluarse por separado.

## Documentación pública frente a materiales internos

**Para ser claros: este repositorio se publica de forma abierta, por lo que «materiales internos» significa «escrito para el propio equipo y no curado para lectores externos», NO «confidencial».**
Cualquier contenido inadecuado para su divulgación pública debe **eliminarse** antes de la publicación en lugar de limitarse a etiquetarlo como «interno» — las etiquetas no ofrecen seguridad.

| Capa | Criterio | Documentos representativos |
|---|---|---|
| **Pública** (fachada del proyecto) | Los lectores externos pueden comprender, ejecutar y contribuir usando estos documentos | [getting-started.md](getting-started.md), [project-progress.md](project-progress.md), [architecture-overview.md](architecture-overview.md), [agent.md](agent.md), [development-and-ci.md](development-and-ci.md), [project-description.md](../../../project-description.md), [built-from-scratch.md](../../../built-from-scratch.md), [members.md](../../../members.md) (nombres reales eliminados) |
| **Temática** (detalles técnicos, también legible públicamente) | Profundización en un único tema sin contexto interno del equipo | frontend / backend / ui / mobile-guide / train-studio / model-serving / integrations / configuration / deploy-network / storage-file-structure / tenant-tiers / marketplace-community / workflows-block-source-index / ascend-310-vision-8-models |
| **Interna** (debe revisarse caso por caso antes del lanzamiento) | Registros de procesos del equipo, estado operativo en vivo, planes o informes fechados que exponen contexto interno o conclusiones obsoletas si se publican tal cual | `docs/internal/reports/*` (informes de fase de refactorización en PDF/TeX, movidos desde `docs/reports/` el 2026-09-30), [demo1-platform-fixes.md](../../../demo1-platform-fixes.md), [cross-disciplinary-6-demo-plan.md](../../../cross-disciplinary-6-demo-plan.md), [cloudflare-tunnel-demo.md](../../../cloudflare-tunnel-demo.md), [modelarts-live-operations.md](../../../modelarts-live-operations.md), [cce-swr-deploy-guide.md](../../../cce-swr-deploy-guide.md), operaciones de revisión de AppGallery y eliminación de cuentas bajo [release/](../../../release/), [production-readiness.md](../../../production-readiness.md) (incluyendo topología de producción y elementos sin cerrar) |

Reglas y elementos de acción:

1. Todo **material interno** nuevo debe ubicarse bajo `docs/internal/`, y los archivos dentro de `docs/internal/` no deben ser referenciados por la documentación pública.
2. La conservación de cada documento interno se decide caso por caso: curarlo y moverlo fuera si es adecuado para la documentación pública, o eliminarlo en caso contrario (el historial de Git sirve como archivo; véase la regla de mantenimiento 5 más abajo).
3. **Movimiento ejecutado el 2026-09-30 según lo acordado**: `docs/reports/` (2 archivos PDF + 2 informes TeX de refactorización) se movió en bloque a `docs/internal/reports/` y se conservó en lugar de eliminarse (decisión seguida en el issue #176). No se rompió ningún enlace: una comprobación en todo el repositorio confirmó que ningún documento enlazaba a esos archivos antes de moverlos.
4. La regla de mantenimiento 5 rige los **nuevos** informes de entrega y las instantáneas fechadas: no los añada al árbol activo de documentación. Los informes históricos existentes siguen la regla 3 (ubicados en `docs/internal/`), sin añadir ninguno nuevo.

## Reglas de mantenimiento

1. El estado a nivel de proyecto pertenece estrictamente a `project-progress.md`; los documentos temáticos no deben hacer afirmaciones más optimistas.
2. Las API exactas siguen la especificación OpenAPI de FastAPI, el código fuente de los enrutadores y las pruebas; no duplique tablas completas de endpoints.
3. Las nuevas funcionalidades deben verificarse siempre en `frontend/src/App.tsx`, `backend/app/main.py`, la implementación de ejecución y las pruebas.
4. Los adaptadores, las vistas previas de configuración o los proveedores falsos no demuestran capacidad real en la nube.
5. Los informes de entrega y las instantáneas fechadas no se mantienen en el árbol activo de documentación; el historial de Git es el archivo.
6. Para LaTeX, haga commit únicamente de los archivos `.tex`/`.pdf` conservados intencionadamente; nunca haga commit de `.aux`, `.log` ni `.out`.

## Inicio

```powershell
docker compose up --build
```

- Frontend: `http://127.0.0.1:5173`
- Comprobación de estado (health check): `http://127.0.0.1:5000/health`
