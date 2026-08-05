---
name: wave-train-yolo
description: Prepare a controlled YOLO training run in WAVE after validating a project dataset version, model, parameters, provider, GPU SKU, balance, readiness, and cost risk. Use for train YOLO, start training, ModelArts or AutoDL training, 训练 YOLO, 创建训练任务, or 云端训练. Always creates an approval proposal first; never creates a job or paid compute before human approval in WAVE.
---

# WAVE Train YOLO

Prepare one exact Tier 2 training proposal. Human approval happens only in the
WAVE interface.

## Required context

Collect or resolve:

- one project and one ready dataset version;
- YOLO model name;
- epochs, batch, image size, optimizer;
- provider and GPU/SKU;
- maximum duration or budget when applicable.

Ask only for fields that cannot be safely resolved. Preserve values the user
gave explicitly; never replace the dataset with `coco8.yaml` or substitute
default training parameters without saying so.

## Workflow

1. Call `training_prepare` with the exact context and parameters.
2. The service must validate:
   - readable project and version;
   - non-empty train and validation splits;
   - annotation readiness;
   - supported model/parameters;
   - provider/SKU availability, readiness, balance, and cost mode.
3. Show the returned proposal summary, including project, version, model,
   parameters, provider, GPU, estimated cost, and whether approval may create
   a real paid resource.
4. Tell the user to approve or reject the proposal in WAVE.
5. Stop. Do not poll for or simulate approval.
6. After WAVE reports an approved/executed proposal, return the single job ID,
   single compute-session ID, and monitoring link.

## Success criteria

Before approval, the only new business record is a proposal. After one human
approval, WAVE creates at most one `TrainingJob` and one `ComputeSession`, and
retries return the same execution result.

## Stop and ask

Stop for ambiguous versions, empty validation data, unsupported models,
unavailable SKU, insufficient balance, provider not ready, or unbounded real
cost. State the exact failing check.

## Safety

Never call an approval tool. Never claim Fake Provider or simulation is a real
cloud job. PAI remains informational until WAVE reports verified readiness.
