# ONNX service boundary

The current persisted service runs ONNX Runtime on CPU in the WAVE backend.
Its endpoint and API key are real persisted resources, but it is not a managed
elastic cloud deployment. The plaintext API key is returned only once.
