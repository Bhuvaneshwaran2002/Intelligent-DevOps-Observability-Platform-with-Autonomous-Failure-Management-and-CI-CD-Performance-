FROM ubuntu:24.04 AS python-runtime
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y \
    && apt-get install -y --no-install-recommends python3.12 ca-certificates libstdc++6 libgomp1 \
    && rm -rf /var/lib/apt/lists/*

FROM python-runtime AS dependencies
RUN apt-get update && apt-get install -y --no-install-recommends python3.12-venv
RUN python3.12 -m venv /tmp/installer && python3.12 -m venv --without-pip /opt/venv
COPY requirements-runtime.txt /tmp/
RUN /tmp/installer/bin/pip --python /opt/venv install --only-binary=:all: --no-cache-dir -r /tmp/requirements-runtime.txt \
    && /tmp/installer/bin/pip --python /opt/venv check

FROM python-runtime
ENV PATH="/opt/venv/bin:${PATH}"
COPY --from=dependencies /opt/venv /opt/venv
WORKDIR /srv
RUN install -d -o 10001 /models
RUN python -c "import fastapi, joblib, numpy, pandas, uvicorn; from sklearn.ensemble import IsolationForest"
COPY app app
COPY data data
USER 10001
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","8000"]
