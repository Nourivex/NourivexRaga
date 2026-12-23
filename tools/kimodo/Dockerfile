FROM pytorch/pytorch:2.6.0-cuda12.4-cudnn9-runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/root/.cache/huggingface \
    DATA_DIR=/data

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    build-essential \
    cmake \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN rm -f /opt/conda/bin/cmake && pip install --no-cache-dir \
    -r requirements.txt \
    pygltflib \
    bitsandbytes \
    fastapi \
    uvicorn \
    "git+https://github.com/nv-tlabs/kimodo.git"

COPY kimodo_glb.py kimodo_qwen_encoder.py api.py ./

RUN mkdir -p /data /root/.cache/huggingface

EXPOSE 8000

CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000"]
