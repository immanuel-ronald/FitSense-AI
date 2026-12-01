import asyncio

import pytest

from app.services import account_deletion


USER_ID = "91f5dd82-21ba-4ec5-83b8-aed056ee7c12"


class FakeAsyncClient:
    def __init__(self, *, timeout) -> None:
        self.timeout = timeout
        self.request = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args) -> None:
        return None

    async def delete(self, url: str, *, headers: dict[str, str], json: dict[str, bool]):
        self.request = {"url": url, "headers": headers, "json": json}
        return type("Response", (), {"status_code": 204})()


def test_admin_delete_targets_only_verified_uuid_and_uses_server_credentials(monkeypatch) -> None:
    clients = []

    def create_client(*, timeout):
        client = FakeAsyncClient(timeout=timeout)
        clients.append(client)
        return client

    monkeypatch.setattr(account_deletion.httpx, "AsyncClient", create_client)
    asyncio.run(
        account_deletion.delete_auth_user(
            USER_ID,
            supabase_url="https://project.supabase.co/",
            service_role_key="server-only-key",
        )
    )

    assert clients[0].request == {
        "url": f"https://project.supabase.co/auth/v1/admin/users/{USER_ID}",
        "headers": {
            "apikey": "server-only-key",
            "Authorization": "Bearer server-only-key",
            "Content-Type": "application/json",
        },
        "json": {"should_soft_delete": False},
    }


def test_admin_delete_rejects_non_uuid_before_network_call(monkeypatch) -> None:
    def fail_if_called(**_kwargs):
        raise AssertionError("Supabase must not be called for an invalid user ID.")

    monkeypatch.setattr(account_deletion.httpx, "AsyncClient", fail_if_called)
    with pytest.raises(ValueError, match="verified Supabase user ID is invalid"):
        asyncio.run(
            account_deletion.delete_auth_user(
                "not-a-user-id",
                supabase_url="https://project.supabase.co",
                service_role_key="server-only-key",
            )
        )


def test_admin_delete_rejects_unsuccessful_supabase_response(monkeypatch) -> None:
    client = FakeAsyncClient(timeout=None)

    async def forbidden(*_args, **_kwargs):
        return type("Response", (), {"status_code": 403})()

    client.delete = forbidden
    monkeypatch.setattr(account_deletion.httpx, "AsyncClient", lambda **_kwargs: client)

    with pytest.raises(account_deletion.SupabaseAccountDeletionError) as error:
        asyncio.run(
            account_deletion.delete_auth_user(
                USER_ID,
                supabase_url="https://project.supabase.co",
                service_role_key="server-only-key",
            )
        )
    assert error.value.status_code == 403
