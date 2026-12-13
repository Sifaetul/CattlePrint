FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential libgl1 libglib2.0-0 curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system cattleprint \
    && useradd --system --gid cattleprint --home-dir /home/cattleprint cattleprint

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

COPY --chown=cattleprint:cattleprint . .
RUN mkdir -p /app/storage/uploads /app/storage/cropped /app/model \
    && chown -R cattleprint:cattleprint /app/storage /app/model

USER cattleprint
EXPOSE 8000
CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
