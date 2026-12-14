# Progreso actual de WAVE-cloud

[English](../../../project-progress.md) · [简体中文](../../zh-CN/docs/project-progress.md) · [繁體中文](../../zh-TW/docs/project-progress.md) · [日本語](../../ja/docs/project-progress.md) · [Français](../../fr/docs/project-progress.md) · **Español**

| Atributo | Valor actual |
|---|---|
| Fecha de alineación | 2026-07-31 |
| Línea base de código | Línea base de publicación abierta: `main` @ `08362e2`; los cambios de preparación del lanzamiento se acumulan en `dev` (política de ramas seguida en #181). La matriz de capacidades siguiente fue **auditada elemento por elemento por última vez** en `dev` @ `e5248b3` (2026-07-31); desde entonces tanto `main` como `dev` han avanzado sin una reauditoría completa elemento por elemento — la actualización de la matriz se sigue en #186 |
| Conclusión general | Existen un plano de control bastante completo y varios bucles cerrados de ejecución reales; **aún no está listo para producción, y no debe describirse como si las tres nubes, la sinergia nube-borde, la facturación y todos los flujos de trabajo estuvieran completamente cerrados** |

Este documento es la única fuente de verdad para el estado a nivel de proyecto y los riesgos de producción. Véase [architecture-overview.md](architecture-overview.md) para la arquitectura y [agent.md](agent.md) para el Agent.

## Matriz de capacidades

| Área | Estado | Hechos y límites actuales |
|---|---|---|
| Inicio de sesión, espacios de trabajo, miembros, equipos, roles, papelera | Implementado | Puntos de entrada frontend/backend, permisos y persistencia conectados |
| Proyectos, conjuntos de datos, anotación de cajas delimitadoras, versiones, análisis, exportación COCO | Implementado | El bucle principal de datos funciona; el linaje de datos a gran escala y el almacenamiento distribuido están fuera del alcance actual |
| Páginas de entrenamiento de proyectos y lienzo de arquitectura de entrenamiento | Implementado (plano de control) | Se pueden crear tareas y configurar arquitecturas; aún falta verificar el mapeo completo de parámetros TaskSpec entre distintos ejecutores |
| Edición, validación, paso único y ejecución de Workflows | Parcial | Existen manejadores reales para COCO, entrenamiento y exportación de modelos; los bloques restantes aún contienen manejadores simulados explícitos; el DSL solo admite un subconjunto lineal de `nn.Sequential` |
| Asistente de flujos de trabajo por escenario | Implementado (generación de borradores) | Pregunta sobre variables clave que afectan al DAG y genera un borrador validado y editable; no implica que todos los bloques del flujo puedan ejecutarse contra backends reales |
| Biblioteca de modelos y Marketplace | Implementado (MVP) | Existen flujos básicos de exploración, carga y comunidad; no es un mercado comercial completo |
| WAVE Agent | Parcial | `/agent`, 6 Skills, 16 herramientas fijas, PAT, MCP, propuestas de nivel 2, aprobación humana y ejecución idempotente están conectados; la disponibilidad real de DeepSeek/Pangu aún depende de `/llm/test` y de la aceptación en el entorno de destino |
| Training Agent local | Parcial | Reclama trabajos en estado `queued`, ejecuta `tools/wave_train.py` e informa registros/métricas/estado terminal; la cola fiable, recuperación ante cancelación, aislamiento y coordinación multi-worker siguen sin cerrar |
| AutoDL | Implementado (bucle cerrado real) | Verificado: saldo, creación, entrenamiento, estado, artefacto, apagado/liberación; los reintentos de nivel productivo, la compensación y la conciliación de facturación aún requieren endurecimiento |
| Huawei ModelArts | Implementado (bucle cerrado real) | Verificado: creación, estado/registro, detención, artefacto en OBS y saldo en BSS; multirregión, recuperación ante desastres y facturación exacta siguen sin cerrar |
| Aliyun PAI | Sin cerrar | Existen el adaptador y la configuración independiente `ALIYUN_*`, pero aún no hay validación real de extremo a extremo con cuenta; no puede marcarse como disponible |
| Mercado de cómputo y precios | Parcial | El ciclo de vida de proveedores y parte de la billetera real funcionan; los SKU, el inventario y los precios de referencia aún incluyen catálogos locales, y los cargos finales siguen las facturas del proveedor |
| Servicio en línea ONNX | Implementado (bucle en un solo nodo) | El servicio persistente, claves API de un solo uso, CPU ONNX Runtime e inferencia real de imágenes funcionan; no es de alta disponibilidad, ni multiinstancia, ni GPU, ni Ascend Serving |
| Despliegue e inferencia genéricos | Sin cerrar | Quedan rutas de marcadores de posición/resultados fijos; no debe confundirse con el servicio ONNX real |
| Ascend 310 | Parcial | Existen POC en dispositivo para ocho clases de modelos/algoritmos; aún no integrados en un ciclo de vida unificado de tareas, publicación, reversión y monitoreo |
| Executor | Sin cerrar | El cliente histórico puede ejecutar shell/python/docker, pero el enrutador de producto está desmontado y las credenciales de dispositivo, la cola de comandos, la lista de permitidos y el entorno aislado (sandbox) están incompletos; solo auditoría aislada |
| Pagos, suscripciones y conciliación de plataforma | Sin cerrar | Existen esquemas/stubs; no hay bucle real de pago, reembolso ni conciliación |
| Páginas residuales (Vision Events, NAS/categorías de proyecto, etc.) | Sin cerrar o eliminado | Las rutas reales de `App.tsx` son la fuente de verdad; nunca declare entrega basándose en archivos residuales |

## Evidencia real verificada

- AutoDL: ejecución de entrenamiento con 4090 + YOLO11n que cubre creación de instancia, registros/estado, artefactos y liberación.
- ModelArts: trabajo real de entrenamiento, estado/registros, detención, artefactos en OBS y consulta de saldo en BSS.
- Entrenamiento local: Training Agent inicia el ejecutor real de YOLO y devuelve el estado de la tarea.
- Publicación de modelos: CPU ONNX Runtime en un solo nodo carga modelos y ejecuta inferencia real.
- Ascend 310: POC de ingeniería en ocho clases incluyendo detección, clasificación, segmentación y seguimiento.

Una única ejecución de aceptación demuestra que la cadena mínima correspondiente funciona — no demuestra que la planificación de producción, la recuperación ante desastres, todas las regiones/SKU o la liquidación de costos estén completas.

## Límites clave

### Agent y ejecutores

- WAVE Agent solo llama a herramientas de esquema fijo; el entrenamiento y el despliegue generan primero una propuesta que debe ser aprobada por una persona autenticada en la interfaz web.
- MCP no dispone de herramientas de aprobación de propuestas, shell, Python, Docker ni Executor.
- Training Agent solo ejecuta tareas de entrenamiento ya creadas y no acepta lenguaje natural.
- Executor es una POC histórica de alto riesgo desmontada y no forma parte del Agent actual del producto.

### Nube y costos

- AutoDL y ModelArts pueden describirse como que han «completado un bucle cerrado mínimo de entrenamiento real», nunca como una «plataforma de planificación multinube de nivel productivo».
- PAI solo puede describirse como «Adaptador pendiente de aceptación real».
- Los SKU/precios de referencia, los saldos simulados y las vistas previas de carga útil (payload) deben etiquetar explícitamente su origen.
- Los secretos de la nube nunca deben almacenarse en el navegador, en TaskSpec, en el chat, en cargas útiles de base de datos ni en registros.

### Entrenamiento y flujos de trabajo

- Los parámetros de la página, TaskSpec, el comando del ejecutor y los metadatos del artefacto deben coincidir; nunca recurra silenciosamente a `coco8.yaml` ni a parámetros predeterminados.
- Los valores devueltos por un flujo de trabajo deben etiquetar su origen real, simulado, POC o de marcador de posición.
- Lo que genera el asistente por escenario es un borrador editable; no significa que los modelos, fuentes de datos, ROI o manejadores correspondientes estén configurados.

## Bloqueos de producción

| Prioridad | Bloqueo | Criterio de cierre |
|---|---|---|
| P0 | La limitación de tasa usa estado en proceso | Migrar a almacenamiento compartido como Redis y superar pruebas de concurrencia entre workers |
| P0 | Los workers en segundo plano de `lifespan` se inician una vez por cada worker de Gunicorn | Dividir en un servicio independiente o usar bloqueo distribuido, demostrando que cada tarea se ejecuta una sola vez |
| P0 | El entrenamiento en la nube y local carece de una cola fiable unificada | Implementar cola duradera, idempotencia, cancelación, tiempos de espera, reintentos, recuperación, compensación de fallos y validación de artefactos |
| P0 | Mapeo de parámetros multicapa desde TaskSpec al ejecutor | Aserción de extremo a extremo de que las entradas de la interfaz, el comando ejecutado y los metadatos del artefacto coinciden |
| P0 | Riesgo de ejecución arbitraria de comandos en Executor | Mantener deshabilitado hasta completar identidad efímera de dispositivo, firma/lista de permitidos, sandbox, cuotas y auditoría |
| P0 | Sin aceptación real para PAI | Completar la aceptación de creación/estado/registro/detención/artefacto en OSS/liberación y escenarios de fallo |
| P0 | La configuración de producción sigue dependiendo de ajustes manuales correctos | Exigir `WAVE_PRODUCTION=true`, TLS real, base de datos distinta de SQLite, inyección de secretos y aceptación de migración/reversión |
| P1 | Observabilidad y recuperación insuficientes | Completar métricas, trazas, alertas, manuales operativos de guardia, copias de seguridad cifradas, recuperación y simulacros de fallos |
| P1 | Falta bucle cerrado de pagos y costos | Completar pagos, reembolsos, cuotas, alertas de presupuesto, facturación de proveedores y conciliación de plataforma |
| P1 | Fácil confusión entre rutas simuladas y reales | Etiquetar explícitamente los orígenes en API/UI y prohibir el uso accidental de rutas simuladas en producción |

Las salvaguardas implementadas (aunque aún insuficientes) incluyen: el modo producción rechaza el secreto JWT predeterminado, CORS con comodín y SQLite; ya están implementados los límites de carga, bloqueo de inicio de sesión, limitación de tasa de solicitudes, imagen Gunicorn, plantillas Nginx TLS y scripts de respaldo.

## Próximos pasos

1. Completar primero la limitación de tasa compartida, el worker de tareas independiente, la cola fiable y el mapeo único de TaskSpec.
2. Corregir y ejecutar la aceptación real de PAI; añadir cobertura de idempotencia, compensación, costos y escenarios de fallo para AutoDL/ModelArts.
3. Reemplazar uno por uno los manejadores simulados de flujos de trabajo y unificar el ciclo de vida de publicación entre modelos, artefactos, ONNX y Ascend.
4. Completar TLS de producción, base de datos, monitoreo, respaldo/restauración y pruebas de capacidad y fallos.
5. Completar la aceptación humana de Agent y facturación frente a entornos reales de DeepSeek/Pangu y proveedores de facturación.
