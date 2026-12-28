FROM python:3.12-slim
WORKDIR /srv
COPY requirements-runtime.txt .
RUN pip install --no-cache-dir -r requirements-runtime.txt && mkdir /models && chown 10001 /models
COPY app app
COPY data data
USER 10001
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","8000"]
