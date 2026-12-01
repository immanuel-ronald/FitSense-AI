from uuid import UUID

import httpx


class SupabaseAccountDeletionError(Exception):
    def __init__(self, status_code: int) -> None:
        super().__init__("Supabase did not accept the account deletion request.")
        self.status_code = status_code


async def delete_auth_user(
    user_id: str,
    *,
    supabase_url: str,
    service_role_key: str,
) -> None:
    if not service_role_key:
        raise RuntimeError("Account deletion is not configured.")
    try:
        verified_user_id = str(UUID(user_id))
    except ValueError as error:
        raise ValueError("The verified Supabase user ID is invalid.") from error

    async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=3.0)) as client:
        response = await client.delete(
            f"{supabase_url.rstrip('/')}/auth/v1/admin/users/{verified_user_id}",
            headers={
                "apikey": service_role_key,
                "Authorization": f"Bearer {service_role_key}",
                "Content-Type": "application/json",
            },
            json={"should_soft_delete": False},
        )
    if response.status_code not in {200, 204}:
        raise SupabaseAccountDeletionError(response.status_code)
