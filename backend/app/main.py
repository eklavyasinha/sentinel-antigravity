from __future__ import annotations

from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

# Load optional .env BEFORE importing routes/provider/store so config env vars are honored
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
load_dotenv(PROJECT_ROOT / ".env", override=False)
load_dotenv(override=False)

from app.api.routes import router as api_router

app = FastAPI(
    title="SENTINEL — General-Purpose Multi-Agent AI Workspace",
    description="Unified multi-agent workspace with specialized agents, dynamic orchestration, custom Agent Builder, model selection, and permissioned tools.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)

FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"

if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
else:
    @app.get("/")
    def api_root_info():
        return {
            "service": "SENTINEL Workspace Backend",
            "status": "running",
            "frontend_built": False,
            "docs": "/docs",
            "health": "/api/health",
        }
