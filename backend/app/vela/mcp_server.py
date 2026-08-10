"""Streamable HTTP MCP adapter backed by the shared WAVE Agent Gateway."""

from __future__ import annotations

from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken, TokenVerifier
from mcp.server.auth.settings import AuthSettings
from mcp.server.fastmcp import FastMCP
from mcp.server.fastmcp.exceptions import ToolError
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations

from app.config import get_settings
from app.database import SessionLocal
from app.services.agent_gateway import (
    AgentGatewayError,
    AgentPrincipal,
    AgentToolGateway,
)
from app.services.agent_tokens import AgentTokenError, authenticate_agent_token
from app.vela.feature import is_vela_enabled


_READ_ONLY_CLOSED = ToolAnnotations(
    readOnlyHint=True,
    destructiveHint=False,
    idempotentHint=True,
    openWorldHint=False,
)
_READ_ONLY_EXTERNAL = ToolAnnotations(
    readOnlyHint=True,
    destructiveHint=False,
    idempotentHint=True,
    openWorldHint=True,
)
_SAFE_WRITE_CLOSED = ToolAnnotations(
    readOnlyHint=False,
    destructiveHint=False,
    idempotentHint=False,
    openWorldHint=False,
)
_SAFE_WRITE_EXTERNAL = ToolAnnotations(
    readOnlyHint=False,
    destructiveHint=False,
    idempotentHint=False,
    openWorldHint=True,
)


class WaveAgentTokenVerifier(TokenVerifier):
    async def verify_token(self, token: str) -> AccessToken | None:
        if not is_vela_enabled():
            return None
        db = SessionLocal()
        try:
            authenticated = authenticate_agent_token(db, token)
            return AccessToken(
                token=token,
                client_id=f"wave-agent-token:{authenticated.token_id}",
                scopes=sorted(authenticated.scopes),
                subject=str(authenticated.user_id),
                claims={
                    "token_id": authenticated.token_id,
                    "user_id": authenticated.user_id,
                    "workspace_id": authenticated.workspace_id,
                },
            )
        except AgentTokenError:
            return None
        finally:
            db.close()


_tool_template = FastMCP(
    "WAVE Agent",
    instructions=(
        "Use scoped WAVE tools for vision projects. Tier 2 tools only create "
        "proposals; approval is available exclusively in the WAVE UI."
    ),
    token_verifier=WaveAgentTokenVerifier(),
    auth=AuthSettings(
        issuer_url="http://localhost:5000",
        resource_server_url="http://localhost:5000/api/v1/mcp",
    ),
    stateless_http=True,
    json_response=True,
    streamable_http_path="/",
)


def _principal() -> AgentPrincipal:
    access = get_access_token()
    if access is None or not access.claims:
        raise ToolError("authentication_required")
    try:
        return AgentPrincipal(
            user_id=int(access.claims["user_id"]),
            workspace_id=int(access.claims["workspace_id"]),
            source="mcp",
            scopes=frozenset(access.scopes),
            token_id=str(access.claims["token_id"]),
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise ToolError("invalid_token_context") from exc


def _invoke(tool_name: str, **arguments):
    db = SessionLocal()
    try:
        result = AgentToolGateway(db).invoke(tool_name, _principal(), **arguments)
        # Read tools have uncommitted trace rows; persist the redacted audit trace.
        db.commit()
        return result
    except AgentGatewayError as exc:
        db.rollback()
        raise ToolError(f"{exc.code}: {exc}") from exc
    except Exception as exc:
        db.rollback()
        if isinstance(exc, ToolError):
            raise
        raise ToolError("wave_agent_tool_failed") from exc
    finally:
        db.close()


@_tool_template.tool(
    description="List projects visible in the token-bound workspace.",
    annotations=_READ_ONLY_CLOSED,
)
def projects_list(include_archived: bool = False) -> dict:
    return _invoke("projects_list", include_archived=include_archived)


@_tool_template.tool(
    description="Get one visible project by numeric ID or slug.",
    annotations=_READ_ONLY_CLOSED,
)
def projects_get(project_id: str) -> dict:
    return _invoke("projects_get", project_id=project_id)


@_tool_template.tool(
    description="Summarize live project, dataset, version, training, model, and deployment state.",
    annotations=_READ_ONLY_EXTERNAL,
)
def project_overview(project_id: str) -> dict:
    return _invoke("project_overview", project_id=project_id)


@_tool_template.tool(
    description="List visible datasets, optionally within one project.",
    annotations=_READ_ONLY_CLOSED,
)
def datasets_list(project_id: str | None = None) -> dict:
    return _invoke("datasets_list", project_id=project_id)


@_tool_template.tool(
    description="Get one visible dataset.", annotations=_READ_ONLY_CLOSED
)
def datasets_get(dataset_id: str) -> dict:
    return _invoke("datasets_get", dataset_id=dataset_id)


@_tool_template.tool(
    description="Compute a bounded, evidence-backed dataset audit.",
    annotations=_READ_ONLY_CLOSED,
)
def dataset_audit(dataset_id: str) -> dict:
    return _invoke("dataset_audit", dataset_id=dataset_id)


@_tool_template.tool(
    description="List immutable dataset versions for a project.",
    annotations=_READ_ONLY_CLOSED,
)
def versions_list(project_id: str) -> dict:
    return _invoke("versions_list", project_id=project_id)


@_tool_template.tool(
    description=(
        "Prepare a Tier 2 YOLO training proposal. This never approves or creates "
        "a job/compute session by itself."
    ),
    annotations=_SAFE_WRITE_EXTERNAL,
)
def training_prepare(
    project_id: str,
    version_id: str,
    model: str,
    epochs: int,
    batch: int | str,
    imgsz: int,
    optimizer: str,
    provider: str,
    sku_id: str,
    max_hours: float = 1.0,
    idempotency_key: str | None = None,
    defaults_applied: dict[str, bool] | None = None,
) -> dict:
    return _invoke(
        "training_prepare",
        project_id=project_id,
        version_id=version_id,
        model=model,
        epochs=epochs,
        batch=batch,
        imgsz=imgsz,
        optimizer=optimizer,
        provider=provider,
        sku_id=sku_id,
        max_hours=max_hours,
        idempotency_key=idempotency_key,
        defaults_applied=defaults_applied,
    )


@_tool_template.tool(
    description="Get bounded WAVE and provider status for one training job.",
    annotations=_READ_ONLY_EXTERNAL,
)
def training_status(job_id: str) -> dict:
    return _invoke("training_status", job_id=job_id)


@_tool_template.tool(
    description="Get a bounded training log tail; never returns an unbounded log.",
    annotations=_READ_ONLY_EXTERNAL,
)
def training_logs(job_id: str, max_chars: int = 4000) -> dict:
    return _invoke("training_logs", job_id=job_id, max_chars=max_chars)


@_tool_template.tool(
    description="List model files owned by the token user.",
    annotations=_READ_ONLY_CLOSED,
)
def models_list() -> dict:
    return _invoke("models_list")


@_tool_template.tool(
    description="Get one model file and its ONNX readiness.",
    annotations=_READ_ONLY_CLOSED,
)
def models_get(model_id: str) -> dict:
    return _invoke("models_get", model_id=model_id)


@_tool_template.tool(
    description=(
        "Create a Tier 1 editable Workflow draft from a validated registered-block "
        "spec after an explicit user request. This does not run the workflow."
    ),
    annotations=_SAFE_WRITE_CLOSED,
)
def workflow_create(spec: dict, name: str | None = None) -> dict:
    return _invoke("workflow_create", spec=spec, name=name)


@_tool_template.tool(
    description=(
        "Prepare a Tier 2 persistent ONNX Runtime CPU service proposal. This "
        "never approves or creates the service by itself."
    ),
    annotations=_SAFE_WRITE_EXTERNAL,
)
def deployment_prepare(
    model_id: str,
    name: str | None = None,
    confidence_threshold: float = 0.25,
    idempotency_key: str | None = None,
) -> dict:
    return _invoke(
        "deployment_prepare",
        model_id=model_id,
        name=name,
        confidence_threshold=confidence_threshold,
        idempotency_key=idempotency_key,
    )


@_tool_template.tool(
    description="Get one persisted ONNX service status.",
    annotations=_READ_ONLY_EXTERNAL,
)
def deployment_status(service_id: str) -> dict:
    return _invoke("deployment_status", service_id=service_id)


@_tool_template.tool(
    description=(
        "Inspect a proposal. No MCP tool can approve, reject, or execute a proposal."
    ),
    annotations=_READ_ONLY_CLOSED,
)
def proposals_get(proposal_id: str) -> dict:
    return _invoke("proposals_get", proposal_id=proposal_id)


def create_wave_mcp_runtime() -> tuple[FastMCP, object]:
    """Create a fresh restart-safe runtime; each SDK session manager runs once."""

    settings = get_settings()
    public_base = settings.vela_public_base_url.rstrip("/")
    runtime = FastMCP(
        "WAVE Agent",
        instructions=_tool_template._mcp_server.instructions,
        token_verifier=WaveAgentTokenVerifier(),
        auth=AuthSettings(
            issuer_url=public_base,
            resource_server_url=f"{public_base}/api/v1/mcp",
        ),
        tools=_tool_template._tool_manager.list_tools(),
        stateless_http=True,
        json_response=True,
        streamable_http_path="/",
        transport_security=TransportSecuritySettings(
            enable_dns_rebinding_protection=True,
            allowed_hosts=settings.vela_mcp_allowed_hosts,
            allowed_origins=settings.vela_mcp_allowed_origins,
        ),
    )
    return runtime, runtime.streamable_http_app()


class MCPRuntimeProxy:
    """Stable mount whose target is refreshed for every application lifespan."""

    def __init__(self) -> None:
        self.target = None
        self.disabled = False

    async def __call__(self, scope, receive, send) -> None:
        if not is_vela_enabled() or self.target is None:
            from starlette.responses import JSONResponse

            await JSONResponse(
                {
                    "ok": False,
                    "error": (
                        "wave_agent_disabled"
                        if self.disabled or not is_vela_enabled()
                        else "mcp_runtime_unavailable"
                    ),
                },
                status_code=503,
            )(scope, receive, send)
            return
        await self.target(scope, receive, send)


mcp_runtime_proxy = MCPRuntimeProxy()
