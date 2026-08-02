---
name: wave-monitor-training
description: Monitor an accessible WAVE training job and its provider session using bounded status, log, metric, GPU, artifact, billing, and lifecycle data. Use for training progress, job status, logs, stuck or failed jobs, GPU usage, 训练进度, 任务状态, 日志, or 实例是否释放. Read-only and explicitly separates WAVE state from provider state.
---

# WAVE Monitor Training

Report the current state of one training job without flooding the Agent
context.

## Required context

Use an explicit job ID or resolve exactly one active/recent job in the current
project. Ask when several jobs could match.

## Workflow

1. Call `training_status`.
2. Call `training_logs` only when the user asks for logs or the status reports
   a failure/stall requiring evidence.
3. Report separately:
   - WAVE job state;
   - provider session and remote-job state;
   - current stage and last update;
   - bounded metrics/GPU data;
   - artifacts;
   - cost and release state;
   - actionable errors.
4. For stale jobs, insufficient balance, failed provisioning, or unreleased
   instances, use the service's recommended next action.

## Success criteria

The answer includes the job ID, distinguishes local and provider evidence, and
contains only the bounded log tail returned by WAVE.

## Stop and ask

Stop for an inaccessible or ambiguous job. Do not guess provider state when
the provider is unavailable; label it `unknown` and surface the cause.

## Safety

Do not stop or release resources through this Skill. Resource release is Tier
3 and requires a separate exact-target confirmation path in WAVE.
