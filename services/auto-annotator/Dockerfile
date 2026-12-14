# CUDA 12.8 build: required for Blackwell (sm_120) GPUs such as the RTX 50xx
# series. torch 2.4/cu12.4 ships kernels only up to sm_90 and fails at runtime
# with "no kernel image is available for execution on the device".
FROM pytorch/pytorch:2.11.0-cuda12.8-cudnn9-runtime

WORKDIR /app

# OpenCV (pulled in by ultralytics) links against these GUI/GL system libs.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libxcb1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app/

EXPOSE 8090

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8090"]
