# Dataset audit checks

WAVE may report image and annotation counts, class and split distributions,
invalid or out-of-bounds boxes, empty annotations, and duplicates only when a
stable filename or content fingerprint exists.

Missing measurements must be returned as `not_measured`; they are not zero.
