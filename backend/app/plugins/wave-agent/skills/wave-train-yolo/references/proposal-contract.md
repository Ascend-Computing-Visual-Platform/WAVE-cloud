# Training proposal contract

A proposal includes exact project/version/model parameters, provider/SKU,
price estimate, execution mode, readiness, and a `creates_real_cost` flag.
The immutable version must contain at least one valid detection box in both
the train and valid splits.

Only the authenticated WAVE UI can approve. External MCP clients can prepare
and inspect proposals but cannot resolve them.
