---
name: wave-publish-onnx
description: Prepare publication of an accessible ONNX model as WAVE's persistent single-machine ONNX Runtime CPU inference service. Use for publish or deploy ONNX, create inference endpoint, 模型发布, ONNX 部署, or 在线推理服务. Always creates a Tier 2 proposal first and never describes the service as elastic cloud deployment.
---

# WAVE Publish ONNX

Prepare a persistent WAVE ONNX service with server-enforced human approval.

## Required context

Resolve one accessible model file and a service name. The model filename must
end in `.onnx` and the file must be available to WAVE.

## Workflow

1. Call `models_get` to verify model ownership, format, and availability.
2. Call `deployment_prepare` with the exact model ID, service name, and
   confidence threshold.
3. Show the proposal target, runtime, capability boundary, and risk.
4. Tell the user to approve or reject it in WAVE, then stop.
5. When WAVE reports execution, return service ID, status, invocation URL, and
   the one-time API key only if it is present in that approval response.

## Success criteria

Before approval no deployment or deployment key exists. One approval creates
one persisted service and one hashed key. The plaintext key is shown once and
is never re-readable.

## Stop and ask

Stop for an inaccessible model, missing file, non-ONNX format, duplicate
service name, or unavailable runtime. Never reinterpret another format as
ONNX.

## Safety

This is a single-machine ONNX Runtime CPU service. Do not claim autoscaling,
managed cloud deployment, high availability, or Ascend execution. Stop,
delete, and key rotation are Tier 3 operations and require exact-target
confirmation in WAVE.
