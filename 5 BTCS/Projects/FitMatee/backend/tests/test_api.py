import asyncio

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

import app.main as api
import app.__main__ as railway_entrypoint
from app.__main__ import parse_port
from app.schemas import (
    ChartInterpretRequest,
    ExplainRecommendationRequest,
    ExplanationResponse,
    NormalizedChart,
    NormalizedChartRow,
)


client = TestClient(api.app)


def test_chart_endpoint_requires_a_signed_in_user(monkeypatch) -> None:
    async def unauthorized(_authorization: str | None) -> str:
        raise HTTPException(status_code=401, detail="A signed-in FitSense account is required.")

    monkeypatch.setattr(api, "verify_supabase_access_token", unauthorized)
    response = client.post(
        "/v1/interpret-size-chart",
        json={
            "product_name": "Cotton Shirt",
            "category": "Tops",
            "chart_text": "Size Chest cm M 92",
            "available_sizes": ["M"],
        },
    )
    assert response.status_code == 401


def test_chart_endpoint_passes_only_chart_payload_to_the_interpreter(monkeypatch) -> None:
    async def authorized(_authorization: str | None) -> str:
        return "test-user"

    async def interpret(
        payload: ChartInterpretRequest,
        *,
        api_key: str,
        model: str,
    ) -> NormalizedChart:
        assert payload.chart_text == "Size Chest cm M 92"
        assert api_key == "server-test-key"
        assert model == "test/model"
        return NormalizedChart(
            kind="body",
            rows=[NormalizedChartRow(size="M", measurementsCm={"chest": 92})],
        )

    monkeypatch.setattr(api, "verify_supabase_access_token", authorized)
    monkeypatch.setattr(api, "interpret_with_openrouter", interpret)
    monkeypatch.setattr(api, "OPENROUTER_API_KEY", "server-test-key")
    monkeypatch.setattr(api, "OPENROUTER_MODEL", "test/model")
    response = client.post(
        "/v1/interpret-size-chart",
        headers={"Authorization": "Bearer test-token"},
        json={
            "product_name": "Cotton Shirt",
            "category": "Tops",
            "chart_text": "Size Chest cm M 92",
            "available_sizes": ["M"],
        },
    )
    assert response.status_code == 200
    assert response.json()["rows"] == [{"size": "M", "measurementsCm": {"chest": 92}}]


def test_health_endpoint_needs_no_external_services() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-content-type-options"] == "nosniff"


def test_invalid_request_does_not_echo_submitted_chart_text() -> None:
    secret_text = "private-chart-value"
    response = client.post(
        "/v1/interpret-size-chart",
        json={
            "product_name": "Cotton Shirt",
            "category": "Tops",
            "chart_text": secret_text * 500,
            "available_sizes": ["M"],
        },
    )
    assert response.status_code == 422
    assert secret_text not in response.text
    assert response.json()["detail"] == "Request validation failed."


def test_cors_preflight_rejects_unconfigured_extension_origins() -> None:
    response = client.options(
        "/health",
        headers={
            "Origin": "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers


def test_allowed_origins_accept_exact_extension_ids_only() -> None:
    assert api.parse_allowed_origins(
        "https://api.example.com,chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    ) == [
        "https://api.example.com",
        "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    ]
    with pytest.raises(RuntimeError, match="exact Chromium extension origins"):
        api.parse_allowed_origins("chrome-extension://*")


def test_production_configuration_rejects_local_http_origins() -> None:
    with pytest.raises(RuntimeError, match="must not allow local origins"):
        api.validate_production_configuration(
            "production",
            "https://project.supabase.co",
            "publishable-test-key",
            "service-role-test-key",
            ["http://localhost:5173"],
        )


def test_user_limiter_enforces_per_minute_and_global_daily_limits() -> None:
    limiter = api.UserRequestLimiter(per_minute=1, per_day=2, global_per_day=2)
    asyncio.run(limiter.enforce("user-one"))
    with pytest.raises(HTTPException) as per_user:
        asyncio.run(limiter.enforce("user-one"))
    assert per_user.value.status_code == 429

    asyncio.run(limiter.enforce("user-two"))
    with pytest.raises(HTTPException) as global_limit:
        asyncio.run(limiter.enforce("user-three"))
    assert global_limit.value.status_code == 503


def test_account_deletion_requires_authentication() -> None:
    response = client.post("/v1/account/delete", json={})
    assert response.status_code == 401


def test_account_deletion_uses_only_the_verified_user_id(monkeypatch) -> None:
    calls = {}

    async def authorized(_authorization: str | None) -> str:
        return "91f5dd82-21ba-4ec5-83b8-aed056ee7c12"

    async def delete_auth_user(user_id: str, *, supabase_url: str, service_role_key: str) -> None:
        calls.update(
            user_id=user_id,
            supabase_url=supabase_url,
            service_role_key=service_role_key,
        )

    monkeypatch.setattr(api, "verify_supabase_access_token", authorized)
    monkeypatch.setattr(api, "delete_auth_user", delete_auth_user)
    monkeypatch.setattr(api, "SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setattr(api, "SUPABASE_SERVICE_ROLE_KEY", "server-only-test-key")
    response = client.post(
        "/v1/account/delete",
        headers={"Authorization": "Bearer verified-token"},
        json={},
    )

    assert response.status_code == 204
    assert calls == {
        "user_id": "91f5dd82-21ba-4ec5-83b8-aed056ee7c12",
        "supabase_url": "https://project.supabase.co",
        "service_role_key": "server-only-test-key",
    }


def test_account_deletion_rejects_client_supplied_user_id() -> None:
    response = client.post(
        "/v1/account/delete",
        headers={"Authorization": "Bearer verified-token"},
        json={"user_id": "91f5dd82-21ba-4ec5-83b8-aed056ee7c12"},
    )
    assert response.status_code == 422


def test_account_deletion_requires_server_only_key(monkeypatch) -> None:
    async def authorized(_authorization: str | None) -> str:
        return "91f5dd82-21ba-4ec5-83b8-aed056ee7c12"

    monkeypatch.setattr(api, "verify_supabase_access_token", authorized)
    monkeypatch.setattr(api, "SUPABASE_SERVICE_ROLE_KEY", "")
    response = client.post(
        "/v1/account/delete",
        headers={"Authorization": "Bearer verified-token"},
        json={},
    )
    assert response.status_code == 503
    assert "not configured" in response.json()["detail"]


def test_account_deletion_does_not_report_upstream_failure_as_success(monkeypatch) -> None:
    async def authorized(_authorization: str | None) -> str:
        return "91f5dd82-21ba-4ec5-83b8-aed056ee7c12"

    async def rejected(*_args, **_kwargs) -> None:
        raise api.SupabaseAccountDeletionError(403)

    monkeypatch.setattr(api, "verify_supabase_access_token", authorized)
    monkeypatch.setattr(api, "delete_auth_user", rejected)
    monkeypatch.setattr(api, "SUPABASE_SERVICE_ROLE_KEY", "do-not-return-this-key")
    response = client.post(
        "/v1/account/delete",
        headers={"Authorization": "Bearer verified-token"},
        json={},
    )

    assert response.status_code == 502
    assert "do-not-return-this-key" not in response.text
    assert "could not confirm" in response.json()["detail"]


def test_account_deletion_handles_uncertain_network_result(monkeypatch) -> None:
    async def authorized(_authorization: str | None) -> str:
        return "91f5dd82-21ba-4ec5-83b8-aed056ee7c12"

    async def timeout(*_args, **_kwargs) -> None:
        raise httpx.ReadTimeout("upstream timeout")

    monkeypatch.setattr(api, "verify_supabase_access_token", authorized)
    monkeypatch.setattr(api, "delete_auth_user", timeout)
    monkeypatch.setattr(api, "SUPABASE_SERVICE_ROLE_KEY", "server-only-test-key")
    response = client.post(
        "/v1/account/delete",
        headers={"Authorization": "Bearer verified-token"},
        json={},
    )
    assert response.status_code == 503
    assert "Check your account status" in response.json()["detail"]


def test_rate_limiter_protocol_can_be_replaced_with_shared_implementation(monkeypatch) -> None:
    class RejectRequests:
        async def enforce(self, _user_id: str) -> None:
            raise HTTPException(status_code=429, detail="Shared limit reached.")

    async def authorized(_authorization: str | None) -> str:
        return "test-user"

    monkeypatch.setattr(api, "verify_supabase_access_token", authorized)
    monkeypatch.setattr(api, "rate_limiter", RejectRequests())
    response = client.post(
        "/v1/interpret-size-chart",
        headers={"Authorization": "Bearer verified-token"},
        json={
            "product_name": "Cotton Shirt",
            "category": "Tops",
            "chart_text": "Size Chest cm M 92",
            "available_sizes": ["M"],
        },
    )
    assert response.status_code == 429
    assert response.json()["detail"] == "Shared limit reached."


def test_ai_upstream_failure_is_sanitized(monkeypatch) -> None:
    async def authorized(_authorization: str | None) -> str:
        return "test-user"

    async def failed(*_args, **_kwargs):
        raise RuntimeError("private upstream error and key")

    monkeypatch.setattr(api, "verify_supabase_access_token", authorized)
    monkeypatch.setattr(api, "interpret_with_openrouter", failed)
    monkeypatch.setattr(api, "OPENROUTER_API_KEY", "server-test-key")
    monkeypatch.setattr(
        api,
        "rate_limiter",
        api.UserRequestLimiter(per_minute=12, per_day=100, global_per_day=1000),
    )
    response = client.post(
        "/v1/interpret-size-chart",
        headers={"Authorization": "Bearer verified-token"},
        json={
            "product_name": "Cotton Shirt",
            "category": "Tops",
            "chart_text": "Size Chest cm M 92",
            "available_sizes": ["M"],
        },
    )
    assert response.status_code == 502
    assert "private upstream error" not in response.text
    assert "server-test-key" not in response.text


def test_railway_port_is_validated() -> None:
    assert parse_port("8080") == 8080
    with pytest.raises(ValueError, match="PORT must be an integer"):
        parse_port("not-a-port")
    with pytest.raises(ValueError, match="PORT must be an integer"):
        parse_port("70000")


def test_railway_entrypoint_uses_single_worker_and_platform_port(monkeypatch) -> None:
    call = {}

    def fake_run(app_path: str, **kwargs) -> None:
        call["app_path"] = app_path
        call.update(kwargs)

    monkeypatch.setenv("PORT", "9090")
    monkeypatch.setattr(railway_entrypoint.uvicorn, "run", fake_run)
    railway_entrypoint.main()
    assert call["app_path"] == "app.main:app"
    assert call["host"] == "0.0.0.0"
    assert call["port"] == 9090
    assert call["workers"] == 1
    assert call["access_log"] is False


def test_explanation_endpoint_is_authenticated_and_returns_only_text(monkeypatch) -> None:
    async def authorized(_authorization: str | None) -> str:
        return "test-user"

    async def explain(
        payload: ExplainRecommendationRequest,
        *,
        api_key: str,
        model: str,
    ) -> ExplanationResponse:
        assert payload.recommended_size == "M"
        assert payload.comparisons[0].bodyCm == 94
        assert api_key == "server-test-key"
        assert model == "test/model"
        return ExplanationResponse(explanation="M is the closest chart match.")

    monkeypatch.setattr(api, "verify_supabase_access_token", authorized)
    monkeypatch.setattr(api, "explain_with_openrouter", explain)
    monkeypatch.setattr(api, "OPENROUTER_API_KEY", "server-test-key")
    monkeypatch.setattr(api, "OPENROUTER_MODEL", "test/model")
    response = client.post(
        "/v1/explain-recommendation",
        headers={"Authorization": "Bearer test-token"},
        json={
            "product_name": "Cotton Shirt",
            "category": "Tops",
            "recommended_size": "M",
            "alternative_size": "S",
            "confidence": "medium",
            "comparisons": [
                {
                    "measurement": "chest",
                    "bodyCm": 94,
                    "chartCm": 96,
                    "targetCm": 94,
                    "differenceCm": 2,
                }
            ],
            "missing_information": [],
        },
    )
    assert response.status_code == 200
    assert response.json() == {"explanation": "M is the closest chart match."}
