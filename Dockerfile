FROM python:3.11-slim

WORKDIR /app

# Minimal OS dependencies (no Chrome/Chromium):
# - ca-certificates: TLS roots for outbound HTTPS (Supabase, SMTP, Telegram, etc.)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

COPY requirements-web.txt constraints.txt ./
RUN pip install --no-cache-dir -r requirements-web.txt -c constraints.txt

# Run as an unprivileged user.
RUN groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --create-home --home-dir /home/app --shell /usr/sbin/nologin app

COPY alembic/ alembic/
COPY alembic.ini .
COPY app/ app/
COPY scripts/ scripts/

RUN chmod -R a+rX /app/alembic /app/alembic.ini /app/app /app/scripts

USER app
ENV HOME=/home/app

EXPOSE 8000

CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
