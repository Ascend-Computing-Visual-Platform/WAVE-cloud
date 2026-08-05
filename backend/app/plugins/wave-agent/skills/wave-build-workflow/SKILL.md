---
name: wave-build-workflow
description: Build a WAVE vision workflow DAG from blocks such as dataset loading, annotation filtering, YOLO detection, ONNX export, and deployment. Use for build workflow, create workflow, workflow diagram, vision workflow, 构建工作流, 创建工作流, 工作流, 流程图, 停留时长, or 车辆跟踪. Always creates an editable DAG proposal first; never deploys without human approval in WAVE.
---

# wave-build-workflow

Build a WAVE vision workflow DAG from existing blocks and validate it against the platform's block registry.

## Inputs

- `project_id` (str): WAVE project identifier.
- `description` (str): Natural-language description of what the workflow should accomplish.
- `blocks` (list[str], optional): Specific block IDs to include. When omitted, infer blocks from the description using the platform catalog.

## Outputs

- `dag_json`: Editable workflow DAG serialized as JSON.
- `block_summary`: List of block IDs with their input/output contracts.
- `validation_notes`: Warnings about missing connections, unsupported block combinations, or schema mismatches.
- `next_steps`: Ordered next-step recommendations (annotate → train → export → deploy).

## Required context

Resolve one accessible WAVE project with its block registry. If the project is not specified, ask the user to select one. The block catalog must be loaded so the agent can validate block IDs and their input/output contracts.

## Stop and ask

Stop when the project is inaccessible, the block catalog cannot be loaded, or the description is too ambiguous to infer a valid DAG. Always present a Tier 2 proposal that lists each block, its contract, and any known gaps before creating the workflow. Never create or deploy a workflow without human approval in WAVE.

## Success criteria

- The user confirms the DAG matches their intent.
- All blocks exist in the platform registry (no unknown handlers).
- Every required input port of each block is connected to a compatible output.
- The workflow is saved and linked to the target project.
