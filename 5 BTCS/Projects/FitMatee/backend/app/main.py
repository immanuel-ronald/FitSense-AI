import json
import logging
import os
import re
import time
from collections import deque
from datetime import datetime, timezone
from typing import Annotated, Protocol
from urllib.parse import urlsplit

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.schemas import (
    ChartInterpretRequest,
    AccountDeletionRequest,
    ExplainRecommendationRequest,
    ExplanationResponse,
    NormalizedChart,
)
from app.services.account_deletion import (
    SupabaseAccountDeletionError,
    delete_auth_user,
)
from app.services.openrouter import explain_with_openrouter, interpret_with_openrouter

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
if APP_ENV not in {"development", "production", "test"}:
    raise RuntimeError("APP_ENV must be development, test, or production.")
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "").strip()
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini")


def parse_allowed_origins(value: str) -> list[str]:
    origins: list[str] = []
    for raw_origin in value.split(","):
        origin = raw_origin.strip().rstrip("/")
        if not origin:
            continue
        try:
            parsed = urlsplit(origin)
            hostname = parsed.hostname
        except ValueError as error:
            raise RuntimeError("CORS_ALLOWED_ORIGINS contains an invalid origin.") from error
        if parsed.path or parsed.query or parsed.fragment or parsed.username or parsed.password:
            raise RuntimeError("CORS_ALLOWED_ORIGINS must contain origins only, without paths or credentials.")
        if parsed.scheme == "https" and hostname:
            pass
        elif (
            parsed.scheme == "http"
            and hostname in {"localhost", "127.0.0.1"}
        ):
            pass
        elif parsed.scheme == "chrome-extension" and re.fullmatch(r"[a-p]{32}", parsed.netloc):
            pass
        else:
            raise RuntimeError(
                "CORS_ALLOWED_ORIGINS entries must be HTTPS sites, localhost development origins, "
                "or exact Chromium extension origins."
            )
        try:
            parsed.port
        except ValueError as error:
            raise RuntimeError("CORS_ALLOWED_ORIGINS contains an invalid port.") from error
        origins.append(origin)
    if not origins:
        raise RuntimeError("CORS_ALLOWED_ORIGINS must contain at least one allowed origin.")
    return list(dict.fromkeys(origins))


def validate_production_configuration(
    app_env: str,
    supabase_url: str,
    supabase_publishable_key: str,
    supabase_service_role_key: str,
    allowed_origins: list[str],
) -> None:
    if app_env != "production":
        return
    missing = [
        name
        for name, value in (
            ("SUPABASE_URL", supabase_url),
            ("SUPABASE_PUBLISHABLE_KEY", supabase_publishable_key),
            ("SUPABASE_SERVICE_ROLE_KEY", supabase_service_role_key),
        )
        if not value
    ]
    if missing:
        raise RuntimeError(f"Missing required production configuration: {', '.join(missing)}.")
    try:
        supabase = urlsplit(supabase_url)
    except ValueError as error:
        raise RuntimeError("SUPABASE_URL must be a valid HTTPS URL in production.") from error
    if (
        supabase.scheme != "https"
        or not supabase.hostname
        or supabase.path
        or supabase.query
        or supabase.fragment
        or supabase.username
        or supabase.password
    ):
        raise RuntimeError("SUPABASE_URL must be a valid HTTPS URL in production.")
    try:
        supabase.port
    except ValueError as error:
        raise RuntimeError("SUPABASE_URL must be a valid HTTPS URL in production.") from error
    if any(
        origin.startswith("http://")
        or urlsplit(origin).hostname in {"localhost", "127.0.0.1"}
        for origin in allowed_origins
    ):
        raise RuntimeError("Production CORS configuration must not allow local origins.")


def positive_int_setting(name: str, default: int) -> int:
    raw_value = os.getenv(name)
    if raw_value is None:
        return default
    try:
        value = int(raw_value)
    except ValueError as error:
        raise RuntimeError(f"{name} must be a positive integer.") from error
    if value < 1:
        raise RuntimeError(f"{name} must be a positive integer.")
    return value


class JsonLogFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "timestamp": datetime.fromtimestamp(record.created, timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for field in ("http_method", "http_path", "status_code", "duration_ms", "error_type"):
            value = getattr(record, field, None)
            if value is not None:
                payload[field] = value
        return json.dumps(payload, separators=(",", ":"))


_log_level_name = os.getenv("LOG_LEVEL", "INFO").upper()
_log_level = getattr(logging, _log_level_name, None)
if not isinstance(_log_level, int):
    raise RuntimeError("LOG_LEVEL must be a valid Python logging level.")
_log_handler = logging.StreamHandler()
_log_handler.setFormatter(JsonLogFormatter())
logging.basicConfig(level=_log_level, handlers=[_log_handler])
logger = logging.getLogger("fitsense.api")

allowed_origins = parse_allowed_origins(
    os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:5173")
)
validate_production_configuration(
    APP_ENV,
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SERVICE_ROLE_KEY,
    allowed_origins,
)

is_production = APP_ENV == "production"
app = FastAPI(
    title="FitSense AI API",
    version="0.1.0",
    docs_url=None if is_production else "/docs",
    redoc_url=None if is_production else "/redoc",
    openapi_url=None if is_production else "/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


class AIRateLimiter(Protocol):
    async def enforce(self, user_id: str) -> None: ...


class UserRequestLimiter:
    def __init__(
        self,
        *,
        per_minute: int,
        per_day: int,
        global_per_day: int,
        max_tracked_users: int = 10000,
    ) -> None:
        self.per_minute = per_minute
        self.per_day = per_day
        self.global_per_day = global_per_day
        self.max_tracked_users = max_tracked_users
        self.user_requests: dict[str, deque[float]] = {}
        self.global_requests: deque[float] = deque()
        self.last_pruned = 0.0

    def _prune(self, now: float) -> None:
        if now - self.last_pruned < 300:
            return
        cutoff = now - 86400
        self.global_requests = deque(
            request_time for request_time in self.global_requests if request_time > cutoff
        )
        for user_id, requests in list(self.user_requests.items()):
            while requests and requests[0] <= cutoff:
                requests.popleft()
            if not requests:
                del self.user_requests[user_id]
        self.last_pruned = now

    async def enforce(self, user_id: str) -> None:
        now = time.monotonic()
        self._prune(now)
        requests = self.user_requests.get(user_id)
        if requests is None:
            if len(self.user_requests) >= self.max_tracked_users:
                raise HTTPException(status_code=503, detail="The AI service is temporarily busy.")
            requests = deque()
            self.user_requests[user_id] = requests

        recent_count = sum(1 for request_time in requests if now - request_time < 60)
        if recent_count >= self.per_minute or len(requests) >= self.per_day:
            raise HTTPException(
                status_code=429,
                detail="Your AI request limit was reached. Try again later.",
            )
        if len(self.global_requests) >= self.global_per_day:
            raise HTTPException(
                status_code=503,
                detail="The AI service has reached its daily usage limit. Try again later.",
            )

        requests.append(now)
        self.global_requests.append(now)


rate_limiter: AIRateLimiter = UserRequestLimiter(
    per_minute=positive_int_setting("AI_RATE_LIMIT_PER_MINUTE", 12),
    per_day=positive_int_setting("AI_RATE_LIMIT_PER_DAY", 100),
    global_per_day=positive_int_setting("AI_GLOBAL_RATE_LIMIT_PER_DAY", 1000),
)


@app.middleware("http")
async def log_api_request(request: Request, call_next):
    started_at = time.monotonic()
    response = await call_next(request)
    logger.info(
        "api_request",
        extra={
            "http_method": request.method,
            "http_path": request.url.path,
            "status_code": response.status_code,
            "duration_ms": round((time.monotonic() - started_at) * 1000, 2),
        },
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    request: Request,
    error: RequestValidationError,
) -> JSONResponse:
    safe_errors = [
        {
            "location": [str(part) for part in item.get("loc", ())],
            "message": "Invalid or missing field value.",
            "type": item.get("type", "value_error"),
        }
        for item in error.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={"detail": "Request validation failed.", "errors": safe_errors},
    )


@app.exception_handler(Exception)
async def unexpected_error_handler(request: Request, error: Exception) -> JSONResponse:
    logger.error(
        "unhandled_api_error",
        extra={
            "http_method": request.method,
            "http_path": request.url.path,
            "status_code": 500,
            "error_type": type(error).__name__,
        },
    )
    return JSONResponse(status_code=500, content={"detail": "An internal API error occurred."})


async def verify_supabase_access_token(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="A signed-in FitSense account is required.")
    if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
        raise HTTPException(status_code=503, detail="Authentication is not configured on the API.")
    token = authorization.removeprefix("Bearer ").strip()
    if not token or len(token) > 8192:
        raise HTTPException(status_code=401, detail="The sign-in token is invalid.")
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(8.0, connect=3.0)) as client:
            response = await client.get(
                f"{SUPABASE_URL}/auth/v1/user",
                headers={
                    "apikey": SUPABASE_PUBLISHABLE_KEY,
                    "Authorization": f"Bearer {token}",
                },
            )
    except httpx.HTTPError as error:
        raise HTTPException(status_code=503, detail="Could not verify the FitSense session.") from error
    if response.status_code in (401, 403):
        raise HTTPException(status_code=401, detail="Your session expired. Sign in again.")
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail="Could not verify the FitSense session.")
    try:
        user_data = response.json()
    except ValueError as error:
        raise HTTPException(status_code=503, detail="Could not verify the FitSense session.") from error
    if not isinstance(user_data, dict):
        raise HTTPException(status_code=503, detail="Could not verify the FitSense session.")
    user_id = user_data.get("id")
    if not isinstance(user_id, str) or not user_id:
        raise HTTPException(status_code=401, detail="The sign-in token is invalid.")
    return user_id


async def enforce_user_rate_limit(user_id: str) -> None:
    await rate_limiter.enforce(user_id)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/v1/account/delete", status_code=204)
async def delete_account(
    _payload: AccountDeletionRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> Response:
    user_id = await verify_supabase_access_token(authorization)
    if not SUPABASE_SERVICE_ROLE_KEY:
        raise HTTPException(
            status_code=503,
            detail="Account deletion is not configured on the API. Contact FitSense support.",
        )
    try:
        await delete_auth_user(
            user_id,
            supabase_url=SUPABASE_URL,
            service_role_key=SUPABASE_SERVICE_ROLE_KEY,
        )
    except SupabaseAccountDeletionError as error:
        logger.warning(
            "supabase_account_deletion_rejected",
            extra={"status_code": error.status_code},
        )
        raise HTTPException(
            status_code=502,
            detail="Supabase could not confirm account deletion. Your account has not been reported as deleted.",
        ) from error
    except httpx.HTTPError as error:
        raise HTTPException(
            status_code=503,
            detail="Supabase could not confirm account deletion. Check your account status before retrying.",
        ) from error
    return Response(status_code=204)


@app.post("/v1/interpret-size-chart", response_model=NormalizedChart)
async def interpret_size_chart(
    payload: ChartInterpretRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> NormalizedChart:
    user_id = await verify_supabase_access_token(authorization)
    await enforce_user_rate_limit(user_id)
    if not OPENROUTER_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="AI chart interpretation is not configured. Enter a chart manually instead.",
        )
    try:
        return await interpret_with_openrouter(
            payload,
            api_key=OPENROUTER_API_KEY,
            model=OPENROUTER_MODEL,
        )
    except RuntimeError as error:
        raise HTTPException(
            status_code=502,
            detail="The AI could not validate this chart. Use the manual chart entry instead.",
        ) from error


@app.post("/v1/explain-recommendation", response_model=ExplanationResponse)
async def explain_recommendation(
    payload: ExplainRecommendationRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> ExplanationResponse:
    user_id = await verify_supabase_access_token(authorization)
    await enforce_user_rate_limit(user_id)
    if not OPENROUTER_API_KEY:
        raise HTTPException(status_code=503, detail="AI explanations are not configured on the API.")
    try:
        return await explain_with_openrouter(
            payload,
            api_key=OPENROUTER_API_KEY,
            model=OPENROUTER_MODEL,
        )
    except RuntimeError as error:
        raise HTTPException(
            status_code=502,
            detail="The AI explanation could not be validated. The deterministic explanation is still available.",
        ) from error
