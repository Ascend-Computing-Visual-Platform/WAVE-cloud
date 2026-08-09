ARG TRAINER_BASE_IMAGE=ultralytics/ultralytics:latest
FROM ${TRAINER_BASE_IMAGE}

WORKDIR /workspace

ENV PYTHONUNBUFFERED=1 \
    MPLBACKEND=Agg \
    YOLO_CONFIG_DIR=/workspace/.config/Ultralytics

COPY tools/wave_train.py /workspace/wave_train.py
COPY tools/wave_classify.py /workspace/wave_classify.py

ENTRYPOINT ["python", "/workspace/wave_train.py"]
