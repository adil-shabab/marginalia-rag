FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 FASTEMBED_CACHE_PATH=/models
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libpq5 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Bake the local embedding model into the image so first upload is fast and offline.
RUN python -c "from fastembed import TextEmbedding; TextEmbedding('BAAI/bge-small-en-v1.5')"
COPY . .
RUN useradd -m app && mkdir -p /data/media && chown -R app /data /app /models
# Model is baked in – never reach out to the network at runtime.
ENV HF_HUB_OFFLINE=1
USER app
EXPOSE 8000
CMD ["gunicorn", "config.wsgi:application", "-b", "0.0.0.0:8000", "-k", "gthread", "-w", "2", "--threads", "8", "--timeout", "180", "--access-logfile", "-"]
