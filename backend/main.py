"""FastAPI reference backend for Bolo-Bill with Sarvam + Groq Whisper/Llama support."""
from __future__ import annotations

from typing import List, Optional
from backend import config, core

try:
    from fastapi import FastAPI, File, Form, HTTPException, UploadFile
    from fastapi.middleware.cors import CORSMiddleware
    from pydantic import BaseModel, Field

    app = FastAPI(title="Bolo-Bill API", version="1.0.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.ALLOWED_ORIGINS,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    class ExtractedContract(BaseModel):
        intent: str
        customer_name: Optional[str] = None
        amount: Optional[int] = None
        type: Optional[str] = None
        due_date: Optional[str] = None
        item: Optional[str] = None
        corrected_field: Optional[str] = None
        missing: List[str] = Field(default_factory=list)
        language: str = "hi"
        confidence: float = 0.0

    class ConfirmRequest(BaseModel):
        pending_id: str
        confirmed: bool
        selected_customer_id: Optional[int] = None

    @app.get("/api/health")
    def health():
        return {"ok": True, "mock_ai": config.MOCK_AI, "today_ist": core.get_today_ist()}

except ImportError:
    app = None
