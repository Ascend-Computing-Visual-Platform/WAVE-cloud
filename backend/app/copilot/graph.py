"""LangGraph workflow definition — single LLM agent with tool calling."""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

from langgraph.graph import END, StateGraph

from app.copilot import checkpointer as _checkpoint_mod
from app.copilot.context import get_run_context
from app.copilot.llm import get_chat_model, is_balance_error, BALANCE_FALLBACK
from app.copilot.state import CopilotGraphState

# ── Tool definitions (OpenAI function-calling format) ──────────────────────

AGENT_TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "list_datasets",
            "description": "List all datasets available to the user on the WAVE platform.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_workflows",
            "description": "List all workflows the user has created on the WAVE platform.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_workflow",
            "description": (
                "Create a new workflow on the WAVE platform. "
                "Use this whenever the user wants to make, build, create, "
                "or generate a workflow. Infer a short descriptive name "
                "from the user's request if they don't specify one."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": (
                            "A short descriptive name for the workflow. "
                            "Infer from the user's request "
                            "if not explicitly given."
                        ),
                    },
                    "description": {
                        "type": "string",
                        "description": "What this workflow should do, in the user's own words.",
                    },
                },
                "required": ["name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "run_workflow",
            "description": (
                "Run/execute a workflow on the WAVE platform. "
                "Use the url_slug to identify which workflow to run."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "url_slug": {
                        "type": "string",
                        "description": "The url_slug of the workflow to run.",
                    },
                    "input_data": {
                        "type": "object",
                        "description": "Optional input data for the workflow.",
                    },
                },
                "required": ["url_slug"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_job",
            "description": "Create a training job on the WAVE platform.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Name for the training job.",
                    },
                    "epochs": {
                        "type": "integer",
                        "description": "Number of training epochs.",
                    },
                },
                "required": ["name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "ask_human",
            "description": (
                "Pause and ask the user a question by showing them a card with "
                "option buttons.  Use this ONLY as a last resort — always try "
                "to take direct action first with the other tools.\n\n"
                "CRITICAL: You MUST always provide BOTH `question` and "
                "`options`.  A call without these is invalid and will be "
                "rejected.  The `question` is the exact text the user reads "
                "on the card.  Each `options` entry becomes a clickable "
                "button.  Provide 2-4 distinct, short options.\n\n"
                'Example of a VALID call: ask_human(question="What type of '
                'workflow do you need?", options=["Detection", '
                '"Classification", "Segmentation"])\n\n'
                "Do NOT call this tool when you can infer the answer or "
                "use a reasonable default."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "question": {
                        "type": "string",
                        "description": (
                            "REQUIRED. The exact question to display on the card. "
                            "Write a clear, concise question the user can "
                            "answer by clicking one of the options. "
                            'Example: "What type of workflow do you need?"'
                        ),
                    },
                    "options": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": (
                            "REQUIRED. Button labels for the user to choose from. "
                            "Provide 2-4 short, distinct options. "
                            'Example: ["Detection", "Classification", "Segmentation"]'
                        ),
                    },
                },
                "required": ["question", "options"],
            },
        },
    },
]

# ── Tool call helpers ──────────────────────────────────────────────────────


def _run_coroutine(coro):
    """Safely run a coroutine to completion.

    Uses ``asyncio.run`` when no event loop is running (sync context such as
    ``run_message_turn`` which executes via ``to_thread``).  When an event loop
    is already active (e.g. inside ``run_approval_resume`` which runs directly
    in the FastAPI async handler), we cannot nest ``asyncio.run`` — instead we
    offload the coroutine to a *new* thread so it gets its own fresh loop.
    """
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        # No event loop in this thread — safe to use asyncio.run directly.
        return asyncio.run(coro)

    # We are inside an event loop.  Run the coroutine in a dedicated thread.
    import concurrent.futures

    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


def _ingest_tool_chunk(d: dict, tool_calls: list) -> None:
    """Merge one tool-call chunk dict into the accumulating *tool_calls* list."""
    # Flatten nested OpenAI wire format: {function: {name, arguments}}
    name = d.get("name") or (d.get("function") or {}).get("name")
    tc_id = d.get("id")
    arg_val = d.get("args") or d.get("arguments")
    if arg_val is None:
        arg_val = (d.get("function") or {}).get("arguments")

    # Match by id (the common case), else by name
    if tc_id:
        for existing in tool_calls:
            if existing.get("id") == tc_id:
                if name and not existing.get("name"):
                    existing["name"] = name
                _merge_tool_arg(existing, "arguments", arg_val)
                return
        # New tool call
        entry: dict = {"id": tc_id}
        if name:
            entry["name"] = name
        _seed_tool_entry(entry, arg_val)
        tool_calls.append(entry)
    elif name:
        # No id — try matching by name
        for existing in tool_calls:
            if existing.get("name") == name and not existing.get("id"):
                _merge_tool_arg(existing, "arguments", arg_val)
                return
        entry = {"name": name}
        _seed_tool_entry(entry, arg_val)
        tool_calls.append(entry)


def _seed_tool_entry(entry: dict, arg_val: Any) -> None:
    """Store the initial argument value into *entry*."""
    if arg_val is None:
        return
    if isinstance(arg_val, dict):
        entry["args"] = arg_val
    elif isinstance(arg_val, str):
        entry["arguments"] = arg_val


def _merge_tool_arg(existing: dict, key: str, val: Any) -> None:
    """Accumulate a streaming tool-call argument fragment into *existing*."""
    if val is None:
        return
    if isinstance(val, dict):
        # Already-parsed dict (e.g. LangChain ToolCallChunk.args)
        existing["args"] = val
    elif isinstance(val, str):
        cur = existing.get(key, "")
        existing[key] = cur + val


def _parse_tool_args(tc: dict) -> dict[str, Any]:
    """Extract tool call arguments from an accumulated tool-call dict.

    Handles ``args`` (pre-parsed dict), ``arguments`` (JSON string), and the
    nested OpenAI wire format ``function.arguments``.
    """
    # 1) Already-parsed dict via "args"
    if isinstance(tc.get("args"), dict):
        return tc["args"]
    # 2) JSON string via "arguments" or nested "function.arguments"
    for key in ("arguments",):
        raw = tc.get(key)
        if raw is None:
            func = tc.get("function") or {}
            raw = func.get("arguments")
        if isinstance(raw, dict):
            return raw
        if isinstance(raw, str) and raw.strip():
            try:
                return json.loads(raw)
            except (json.JSONDecodeError, TypeError):
                pass
    return {}


# ── Tool execution ─────────────────────────────────────────────────────────


def _is_ask_human_error(result_json: str) -> bool:
    """Return True if *result_json* is an ask_human error (missing question)."""
    try:
        parsed = json.loads(result_json)
        return isinstance(parsed, dict) and "error" in parsed
    except (json.JSONDecodeError, TypeError):
        return False


def _execute_tool(
    tool_name: str, arguments: dict[str, Any], *, content: str = ""
) -> str:
    """Execute a tool and return the result as a JSON string.

    *content* is the LLM's text output that preceded the tool call — used by
    ``ask_human`` to preserve conversational context alongside the interrupt.
    """
    ctx = get_run_context()
    from app.services import copilot_tools

    if tool_name == "list_datasets":
        datasets = copilot_tools.list_datasets(ctx.db, ctx.user)
        return json.dumps(datasets, ensure_ascii=False)

    if tool_name == "list_workflows":
        workflows = copilot_tools.list_workflows(ctx.db, ctx.user)
        return json.dumps(workflows, ensure_ascii=False)

    if tool_name == "create_workflow":
        name = str(arguments.get("name", "Workflow"))
        description = str(arguments.get("description", ""))
        # Try LLM for spec, fall back to basic spec
        spec = _generate_spec_from_description(name, description)
        result = copilot_tools.create_workflow(ctx.db, ctx.user, name, spec)
        return json.dumps(result, ensure_ascii=False)

    if tool_name == "run_workflow":
        url_slug = str(arguments.get("url_slug", ""))
        if not url_slug:
            return json.dumps({"error": "url_slug is required"})
        result = copilot_tools.run_workflow_by_slug(
            ctx.db,
            ctx.user,
            url_slug,
            input_data=arguments.get("input_data"),
        )
        return json.dumps(result, ensure_ascii=False)

    if tool_name == "create_job":
        name = str(arguments.get("name", "Training Job"))
        job = copilot_tools.create_job(ctx.db, ctx.user, name=name)
        return json.dumps(job, ensure_ascii=False)

    if tool_name == "ask_human":
        from langgraph.types import interrupt

        question = str(arguments.get("question", "")).strip()
        options = list(arguments.get("options") or [])

        # `question` is the mandatory text shown on the ask-human card.
        # If the model didn't provide one, return an error as a tool result
        # so the agent loop continues and the LLM can correct itself.
        if not question:
            return json.dumps(
                {
                    "error": (
                        "You called ask_human without the required `question` "
                        "parameter.  The `question` is the text displayed on a "
                        "card shown to the user, alongside clickable `options` "
                        "buttons.  You MUST provide a clear, concise question "
                        "string AND 2-4 short option strings.  Example:\n"
                        '  ask_human(question="What type of workflow do you need?",'
                        ' options=["Detection", "Classification", "Segmentation"])\n'
                        "If you do not actually need the user's input, use one "
                        "of the other tools instead."
                    )
                },
                ensure_ascii=False,
            )

        if not options:
            options = ["OK", "Cancel"]

        # Pause the graph and wait for user response.
        response = interrupt(
            {
                "tool_name": "ask_human",
                "arguments": {"question": question, "options": options},
                "risk": "low",
                "summary": question,
                "content": content,
            }
        )
        # When resumed, `response` contains the user's answer
        answer = (
            response.get("answer", options[0])
            if isinstance(response, dict)
            else str(response)
        )
        return json.dumps(
            {"question": question, "answer": answer, "options": options},
            ensure_ascii=False,
        )

    return json.dumps({"error": f"Unknown tool: {tool_name}"})


def _generate_spec_from_description(name: str, description: str) -> dict[str, Any]:
    """Generate a workflow spec using the LLM, with a sensible fallback."""
    from app.copilot.llm import invoke_llm_json, llm_available

    if llm_available() and description:
        prompt = f"""Generate a WAVE WorkflowSpec JSON for: "{description}"

Available step types:
- wave/dataset_import@v1 — import a dataset
- wave/bounding_box_annotation@v1 — draw bounding boxes on images
- wave/training_config@v1 — configure model training
- wave/model_export@v1 — export trained model
- wave/api_deploy@v1 — deploy model as API
- roboflow_core/object_detection@v1 — run object detection
- roboflow_core/filter@v1 — filter detections

Return valid JSON with: version, inputs, steps, outputs.
Each step needs: type (one of the above), name, inputs (array of strings)."""
        try:
            spec = invoke_llm_json(prompt)
            if spec and "steps" in spec:
                if "version" not in spec:
                    spec["version"] = "1.0"
                if "inputs" not in spec:
                    spec["inputs"] = [{"type": "WorkflowImage", "name": "image"}]
                if "outputs" not in spec:
                    spec["outputs"] = []
                return spec
        except Exception:
            pass

    # Fallback: basic spec with dataset import step
    return {
        "version": "1.0",
        "inputs": [{"type": "WorkflowImage", "name": "image"}],
        "steps": [
            {
                "type": "wave/dataset_import@v1",
                "name": "import_dataset",
                "inputs": ["image"],
            }
        ],
        "outputs": [],
    }


# ── Agent node ─────────────────────────────────────────────────────────────

_logger = logging.getLogger("app.copilot.graph")


def agent_node(state: CopilotGraphState) -> dict[str, Any]:
    """LLM agent with tool calling. The model decides what to do."""
    ctx = get_run_context()
    msg = (state.get("user_message") or "").strip()
    if not msg:
        return {"status": "completed", "plan_summary": "", "events": []}

    llm = get_chat_model(temperature=0.2)
    if llm is None:
        _logger.warning("agent_node LLM not configured — returning fallback")
        fallback = (
            "I'm currently unable to process your request because the AI "
            "service is not configured. Please check your API key settings."
        )
        return {
            "status": "completed",
            "plan_summary": fallback,
            "events": [{"type": "message", "message": fallback}],
        }

    from langchain_core.messages import (
        HumanMessage,
        AIMessage,
        ToolMessage,
        SystemMessage,
    )

    system_prompt = (
        "You are a helpful agent on the WAVE platform. "
        "You MUST take direct action whenever possible. "
        "Use the action tools (create_workflow, create_job, list_datasets, "
        "list_workflows, run_workflow) to fulfil the user's request. "
        "Infer reasonable defaults for any missing parameters — do NOT ask "
        "the user for trivial details like a name.\n\n"
        "ONLY call ask_human when ALL of these are true:\n"
        "  1. You have already performed the obvious action (e.g. created a "
        "workflow, listed datasets) AND the result requires a genuine choice.\n"
        "  2. The choice cannot be reasonably inferred.\n"
        "  3. You have a specific, well-formed question AND 2-4 concrete "
        "options for the user to pick from.\n\n"
        "If none of the tools apply, just respond conversationally."
    )

    messages: list = [SystemMessage(content=system_prompt)]
    # Include conversation history
    history = state.get("messages") or []
    messages.extend(list(history))
    messages.append(HumanMessage(content=msg))

    # Bind tools
    llm_with_tools = llm.bind_tools(AGENT_TOOLS)

    max_turns = 8
    collected_tokens: list[str] = []
    reasoning_parts: list[str] = []
    ask_human_failures = 0  # guard against infinite error loop

    _logger.info(
        "agent_node start  user_msg=%r  history_len=%d  session=%s",
        msg[:200],
        len(history),
        state.get("session_id", "?"),
    )

    for turn in range(max_turns):
        # Stream the LLM response
        full_content = ""
        tool_calls: list[dict[str, Any]] = []

        async def _stream():
            nonlocal full_content
            async for chunk in llm_with_tools.astream(messages):
                # Collect tool calls across streaming chunks.
                # LangChain / OpenAI may deliver arguments in several shapes:
                #   Flat:   {"name": …, "args": …,       "id": …}
                #   Flat:   {"name": …, "arguments": …,   "id": …}
                #   Nested: {"id": …, "function": {"name": …, "arguments": …}}
                # They may also appear in additional_kwargs.tool_calls.
                raw_calls: list = []
                if hasattr(chunk, "tool_calls") and chunk.tool_calls:
                    raw_calls.extend(chunk.tool_calls)
                ak = getattr(chunk, "additional_kwargs", None) or {}
                ak_calls = ak.get("tool_calls", [])
                if isinstance(ak_calls, list):
                    raw_calls.extend(ak_calls)

                for tc in raw_calls:
                    # Normalise to a plain dict (handles TypedDict / Pydantic)
                    d = dict(tc) if not isinstance(tc, dict) else tc
                    _ingest_tool_chunk(d, tool_calls)
                # Collect text tokens
                content = chunk.content
                if isinstance(content, str) and content:
                    full_content += content
                    collected_tokens.append(content)
                    if ctx.on_event and callable(ctx.on_event):
                        ctx.on_event({"type": "token", "token": content})
                # Collect reasoning
                reasoning = getattr(chunk, "reasoning_content", None)
                if reasoning:
                    reasoning_parts.append(reasoning)
                    if ctx.on_event and callable(ctx.on_event):
                        ctx.on_event({"type": "reasoning", "token": reasoning})

        try:
            _run_coroutine(_stream())
        except Exception as exc:
            if is_balance_error(exc):
                return {
                    "status": "failed",
                    "error": "balance",
                    "plan_summary": BALANCE_FALLBACK,
                    "events": [{"type": "error", "message": BALANCE_FALLBACK}],
                }
            raise

        _logger.info(
            "agent_node turn=%d  content_len=%d  tool_calls=%d  reasoning_len=%d",
            turn,
            len(full_content),
            len(tool_calls),
            len("".join(reasoning_parts)),
        )

        if tool_calls:
            # Log raw tool calls for debugging
            for tc in tool_calls:
                _logger.info(
                    "agent_node tool_call  name=%r  args_raw=%r  id=%r",
                    tc.get("name"),
                    tc.get("arguments") or tc.get("args"),
                    tc.get("id"),
                )

            # Normalise tool-call entries for AIMessage: it needs "args" (dict),
            # not our internal "arguments" (JSON string).
            lc_tool_calls: list[dict[str, Any]] = []
            for tc in tool_calls:
                name = tc.get("name", "")
                tc_id = tc.get("id", "")
                parsed = _parse_tool_args(tc)
                lc_tool_calls.append({"name": name, "args": parsed, "id": tc_id})
                _logger.info(
                    "agent_node tool_call_parsed  name=%r  args=%r  id=%r",
                    name,
                    parsed,
                    tc_id,
                )

            # Execute tools and append results
            messages.append(AIMessage(content=full_content, tool_calls=lc_tool_calls))
            for tc in tool_calls:
                tool_name = tc.get("name", "")
                args = _parse_tool_args(tc)
                result = _execute_tool(tool_name, args, content=full_content)
                _logger.info(
                    "agent_node tool_result  name=%r  result_len=%d",
                    tool_name,
                    len(result),
                )

                # If ask_human was called without a question, the tool returns
                # an error JSON.  Track consecutive failures so we don't loop
                # forever when the model keeps retrying the same broken call.
                if tool_name == "ask_human" and _is_ask_human_error(result):
                    ask_human_failures += 1
                    _logger.warning(
                        "agent_node ask_human_error #%d  model keeps calling "
                        "ask_human without a question",
                        ask_human_failures,
                    )
                else:
                    ask_human_failures = 0

                messages.append(
                    ToolMessage(content=result, tool_call_id=tc.get("id", ""))
                )
                if ctx.on_event and callable(ctx.on_event):
                    ctx.on_event(
                        {
                            "type": "tool",
                            "tool": tool_name,
                            "message": f"executed {tool_name}",
                        }
                    )

            # If the model has repeatedly failed to call ask_human correctly,
            # stop looping and give a conversational fallback.
            if ask_human_failures >= 2:
                _logger.warning("agent_node giving up after repeated ask_human failures")
                fallback_text = (
                    "I need a bit more information to help you. "
                    "Could you tell me what you'd like to do?"
                )
                if collected_tokens:
                    fallback_text = "".join(collected_tokens).strip()
                return {
                    "status": "completed",
                    "plan_summary": fallback_text,
                    "events": [
                        {"type": "message", "message": fallback_text}
                    ],
                }

            continue  # Loop again for LLM to process tool results

        # No tool calls — this is the final response
        reasoning_text = "".join(reasoning_parts).strip() if reasoning_parts else None
        _logger.info(
            "agent_node done  reply_len=%d  reasoning_len=%d",
            len(full_content.strip()),
            len(reasoning_text or ""),
        )
        return {
            "status": "completed",
            "plan_summary": full_content.strip(),
            "events": [
                {
                    "type": "message",
                    "message": full_content.strip(),
                    **({"reasoning": reasoning_text} if reasoning_text else {}),
                }
            ],
        }

    _logger.warning("agent_node exceeded max_turns=%d", max_turns)
    return {
        "status": "failed",
        "error": "too many tool calls",
        "events": [{"type": "error", "message": "Tool call loop exceeded"}],
    }


# ── Graph ──────────────────────────────────────────────────────────────────


def build_copilot_graph() -> StateGraph:
    g = StateGraph(CopilotGraphState)
    g.add_node("agent", agent_node)
    g.set_entry_point("agent")
    g.add_edge("agent", END)
    return g


_compiled_graph = None


def get_compiled_graph():
    global _compiled_graph
    if _compiled_graph is None:
        graph = build_copilot_graph()
        _compiled_graph = graph.compile(checkpointer=_checkpoint_mod.get_checkpointer())
    return _compiled_graph
