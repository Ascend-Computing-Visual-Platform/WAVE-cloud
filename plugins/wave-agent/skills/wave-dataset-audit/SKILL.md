---
name: wave-dataset-audit
description: Audit an existing WAVE vision dataset using live image, annotation, class, bounding-box, and train/valid/test split data. Use for dataset quality, annotation coverage, class imbalance, empty labels, invalid boxes, split leakage, small-object readiness, 数据集检查, 标注质量, 类别分布, or 数据划分. Read-only; never invent statistics that WAVE cannot compute.
---

# WAVE Dataset Audit

Inspect the data WAVE already stores and report only computable findings.

## Required context

Resolve one accessible dataset. If the project has several datasets and no
active dataset is available, ask the user to select one.

## Workflow

1. Call `dataset_audit` for the resolved dataset.
2. Review image count, annotation completion, empty/missing labels, class
   distribution, split counts, invalid boxes, duplicate filenames or content
   fingerprints when available, and small-object ratios when dimensions exist.
3. Treat a possible split leak as a finding only when the service provides a
   matching identifier or fingerprint. Otherwise label it `not measured`.
4. Rank findings by their expected effect on training validity.
5. Recommend concrete fixes without modifying data.

## Success criteria

Every numeric claim is present in the tool result. The answer separates
`confirmed findings`, `warnings`, and `not measured`.

## Stop and ask

Stop when the dataset is inaccessible or ambiguous. When there are no images,
return the empty-dataset finding and stop instead of producing generic model
advice.

## Never infer

Do not estimate mAP, leakage, image blur, visual diversity, or label accuracy
without supporting measurements. Do not treat a completed annotation task as
containing an object; valid negative examples may be intentionally empty.

## Output

Return a short quality summary, a table of measured checks, prioritized
actions, and the dataset resource link when provided.
