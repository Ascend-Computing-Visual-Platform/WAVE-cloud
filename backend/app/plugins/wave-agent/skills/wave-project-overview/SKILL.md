---
name: wave-project-overview
description: Summarize a WAVE computer-vision project from live projects, datasets, versions, annotations, training jobs, models, and deployments, then identify evidence-backed next steps. Use for project status, current progress, readiness, what to do next, 项目概况, 当前进度, 训练与模型状态, or 下一步建议. This is read-only and must distinguish real execution, simulation, and placeholders.
---

# WAVE Project Overview

Build a bounded, evidence-backed snapshot of one accessible WAVE project.

## Required context

Resolve the workspace and project from the active WAVE context or the user's
explicit identifiers. If more than one project could match, ask the user to
choose. Never guess a project across workspaces.

## Workflow

1. Call `project_overview` for the resolved project.
2. If the response identifies a dataset problem that materially changes the
   recommendation, offer `$wave-dataset-audit`; do not silently run a large
   audit.
3. Present:
   - project and dataset/version state;
   - annotation completion;
   - recent training jobs and their WAVE/provider states;
   - available model files and ONNX readiness;
   - deployment services;
   - missing steps in dependency order.
4. Preserve the capability labels returned by WAVE:
   `real`, `simulation`, `poc`, or `placeholder`.

## Success criteria

The answer names the project, cites resource IDs or links returned by tools,
and recommends only next steps supported by returned facts.

## Stop and ask

Stop when the project is ambiguous, inaccessible, archived without explicit
request, or the tool reports stale/unavailable data. Explain the missing
context and the exact identifier needed.

## Never infer

Do not infer cloud-job success from a WAVE status alone. Do not call a UI,
stub, Fake Provider, or POC a real cloud execution. Do not invent metrics,
model quality, costs, or deployment scalability.

## Output

Use compact sections: `概况`, `风险/缺口`, `建议下一步`, and `资源`. State when
the result is degraded or partially unavailable.
