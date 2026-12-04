# Skai optional AirLLM runtime

Skai can invoke `skai_airllm.py` as a local JSON-lines sidecar after the user
chooses the AirLLM runtime in Marketplace → Tools. The sidecar uses AirLLM's
layer-wise `AutoModel` API so the desktop app can run a Hugging Face model
whose full weights do not fit in the normal local runtime's memory. AirLLM is
not a default provider and is hidden from the provider selector until its
user-local dependencies are installed.

For normal users, install from the desktop app: open Marketplace → Tools,
select **AirLLM runtime**, review the local dependency and disk requirements,
and choose **Install optional runtime**. Model weights are a separate choice
and are never downloaded by the runtime install action.

For development or a deliberately scripted setup, install from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File .\services\airllm\install.ps1
```

On Linux/macOS use `bash services/airllm/install.sh`. These scripts create a
user-local environment and install AirLLM plus its runtime dependencies; they
are the same local setup boundary used by the Marketplace action, not a
dependency bundled into the default app profile.
Install the PyTorch wheel matching the machine's accelerator when needed. If
CUDA or Apple Metal is unavailable, Skai runs AirLLM on CPU; model loading and
generation will be slower. AirLLM 4-bit and 8-bit compression require CUDA.

AirLLM model IDs must be Hugging Face IDs such as `Qwen/Qwen3-32B` or a local
model directory. The first request may download and split the model into local
layer shards, so choose a cache directory with enough disk space in Skai.
