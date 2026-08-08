# Training status boundaries

WAVE state and provider state are independent observations. A queued WAVE job
does not prove that a provider instance exists. A provider instance that is
running does not prove that the training process is healthy.

Log output is bounded by the service and should not be expanded by the Agent.
