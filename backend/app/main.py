from fastapi import FastAPI

app = FastAPI(title="serv-pos")


@app.get("/api/health")
def health():
    return {"status": "ok"}
