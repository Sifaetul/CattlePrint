"""Authentication requirements for the private field-data API."""

import hmac

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.app.core.config import settings

_bearer = HTTPBearer(auto_error=False)


async def require_api_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> None:
    configured_token = settings.API_ACCESS_TOKEN
    expected = configured_token.get_secret_value() if configured_token else ""

    if not expected or len(expected) < 32:
        if settings.DEBUG:
            return
        raise HTTPException(
            status_code=503,
            detail="The server administrator must configure a strong API_ACCESS_TOKEN.",
        )

    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not hmac.compare_digest(credentials.credentials, expected)
    ):
        raise HTTPException(
            status_code=401,
            detail="A valid bearer token is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
