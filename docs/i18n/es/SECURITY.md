# Política de seguridad

[English](../../../SECURITY.md) · [简体中文](../zh-CN/SECURITY.md) · [繁體中文](../zh-TW/SECURITY.md) · [日本語](../ja/SECURITY.md) · [Français](../fr/SECURITY.md) · **Español**

## Versiones compatibles

Solo el último commit en la rama `main` recibe mantenimiento activo. Este proyecto aún no ha publicado una versión estable; no se garantiza que `dev` ni las etiquetas históricas reciban correcciones de seguridad.

## Informar una vulnerabilidad

**Por favor, no informe vulnerabilidades de seguridad a través de issues públicos de GitHub.** Utilice cualquiera de los canales privados siguientes:

1. **Informe privado de vulnerabilidades de GitHub (recomendado)**: Repositorio → `Security` → `Report a vulnerability` (canal privado de GitHub Security Advisories).
2. Si ese punto de entrada no está disponible: abra un issue en el repositorio **sin ningún detalle técnico**, indicando únicamente que necesita un canal de comunicación privado, y los mantenedores se pondrán en contacto.
3. **Espacio de trabajo del proyecto en Linear (solo miembros del equipo)**: [https://linear.app/wave-cloud](https://linear.app/wave-cloud). Este canal está **restringido a miembros del espacio de trabajo** para triaje y asignación internos; los informantes externos deben usar las dos vías anteriores.

Incluya en la medida de lo posible: versiones o commits afectados, pasos de reproducción o PoC, evaluación del impacto y (si está disponible) la mitigación sugerida. **Nunca** adjunte credenciales reales de cuentas de terceros.

## Nuestros compromisos

- Acusar recibo en un plazo de 5 días hábiles;
- Emitir una resolución en un plazo de 30 días (corrección, mitigación o rechazo con explicación);
- No divulgar detalles públicamente antes de publicar una corrección; el reconocimiento público solo se dará con el consentimiento previo del informante.

## Alcance

Las áreas de principal interés incluyen (entre otras):

- Autenticación y sesiones: validación de JWT, callbacks de OAuth y concesiones (grants) de un solo uso, rutas de cuentas de prueba compartidas;
- Almacenamiento de credenciales: AK/SK de nube vinculados a cuentas (cifrado Fernet), caducidad y alcance de las URL prefirmadas de OBS;
- Superficie de Agent y herramientas: listas de permitidos de herramientas en `backend/app/vela/`, aprobación de propuestas, límites de MCP y aislamiento de la POC histórica de Executor (que **nunca debe** conectarse a Skills/MCP);
- Aislamiento multitenant y cuotas: lecturas no autorizadas entre espacios de trabajo o entre proyectos, omisiones de cuota;
- Flujos de entrenamiento y despliegue: scripts enviados a ejecutores remotos y superficies de inyección de comandos.

**Fuera de alcance**: hallazgos que requieran acceso físico a nivel de proveedor, o que dependan únicamente de marcadores de posición de ejemplo documentados públicamente (como `<bucket>` en `.env.example`).

## Salvaguardas del repositorio

- CI ejecuta el escaneo de secretos gitleaks sobre los **commits añadidos por cada PR** (el job `secrets` en `.github/workflows/ci.yml`, activado en PRs y pushes).
- El escaneo gitleaks de todo el historial se ejecuta en `.github/workflows/secret-scan.yml` con programación semanal más ejecución manual: las filtraciones históricas no pueden borrarse mediante un único push, y activarlo en cada push mantendría `dev`/`main` en rojo de forma permanente, por lo que se mantiene separado del escaneo incremental.
- `.gitleaks.toml` solo incluye en la lista de permitidos falsos positivos verificados manualmente (accesorios de prueba y ejemplos de documentación) mediante patrones exactos, nunca credenciales reales.

### Límite de secretos de CI y despliegue (escenario de fork)

Una vez que el repositorio sea público, cualquiera podrá hacer fork y abrir PRs, por lo que los disparadores y permisos de los workflows constituyen el límite de seguridad. Estado actual verificado:

| Workflow | Disparador | `permissions:` | Secretos utilizados |
|---|---|---|---|
| `ci.yml` | `pull_request` [dev, main], `push` [dev, main] | `contents: read` | Ninguno |
| `secret-scan.yml` | Cron semanal, `workflow_dispatch` | `contents: read` | Ninguno |
| `deploy.yml` | Solo `workflow_dispatch` (manual) | `contents: read` | `DEPLOY_SSH_KEY`, `DEPLOY_HOST`, `DEPLOY_USER` |

Límites de seguridad resultantes:

1. **Los PRs reciben cero secretos**: los tres workflows usan `pull_request` en lugar de `pull_request_target`; `pull_request_target` no existe en el repositorio. Los PRs de forks no reciben ni Secrets ni un `GITHUB_TOKEN` con permiso de escritura — los PRs no confiables no pueden acceder a `DEPLOY_SSH_KEY`.
2. **Los despliegues solo pueden activarse manualmente desde este repositorio**: `deploy.yml` ahora responde únicamente a `workflow_dispatch` y **ya no se ejecuta automáticamente al hacer push a `main`** — sin protección de rama en `main`, «quien puede hacer push a `main` despliega en producción» es el valor predeterminado de mayor riesgo y convertiría una promoción de rama en un lanzamiento silencioso a producción. El job de despliegue también mantiene una guarda `github.repository == 'Ascend-Computing-Visual-Platform/WAVE-cloud'`, de modo que ni siquiera la ejecución manual en un fork lo ejecutará.
3. **Permisos de mínimo privilegio declarados explícitamente**: los tres workflows declaran explícitamente `permissions: contents: read` en lugar de depender de los valores predeterminados del repositorio (que pueden ser de lectura y escritura en repositorios nuevos).

**Endurecimiento programado tras la apertura pública** (no disponible en un repositorio privado de plan Free, seguido bajo WAV-55):

- Añadir `environment: production` al job de despliegue en `deploy.yml`, con revisores obligatorios y restricciones de rama configuradas en el Environment para que los despliegues a producción requieran aprobación humana;
- Habilitar la protección de rama en `main`: exigir PRs, exigir que pasen las comprobaciones de `ci.yml` y prohibir los pushes directos;
- A mediano o largo plazo, considerar reemplazar la clave `DEPLOY_SSH_KEY` de larga duración por credenciales OIDC de corta duración para eliminar las claves estáticas.

**Lista de verificación al añadir un workflow**: nunca use `pull_request_target`; declare explícitamente `permissions:` mínimos; nunca haga referencia a `secrets.` en jobs activados por PR; proteja siempre los jobs de despliegue con una comprobación de repositorio.
