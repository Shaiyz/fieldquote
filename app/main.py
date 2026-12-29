"""FieldQuote API. Run: uv run uvicorn app.main:app --reload"""
import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app import config
from app.routes import auth, billing, business, catalog, dashboard, jobs, public, quotes, referrals, webhooks

logging.basicConfig(level=logging.INFO)
app = FastAPI(title=f"{config.PRODUCT_NAME} API", docs_url="/docs" if config.APP_ENV != "production" else None)


@app.exception_handler(HTTPException)
async def http_error(_: Request, e: HTTPException):
    code = e.detail if isinstance(e.detail, str) else (e.detail or {}).get("code", "error")
    return JSONResponse({"error": code, "detail": e.detail}, status_code=e.status_code)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, e: RequestValidationError):
    return JSONResponse({"error": "invalid", "detail": [{"loc": x["loc"], "msg": x["msg"]} for x in e.errors()]}, status_code=422)


for r in (auth, business, catalog, quotes, public, jobs, dashboard, billing, referrals, webhooks):
    app.include_router(r.router)


@app.get("/health")
def health():
    from app import db
    return {"ok": db.row("SELECT 1 AS ok")["ok"] == 1, "product": config.PRODUCT_NAME}
