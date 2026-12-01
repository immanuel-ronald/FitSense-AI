import os

import uvicorn


def parse_port(value: str) -> int:
    try:
        port = int(value)
    except ValueError as error:
        raise ValueError("PORT must be an integer between 1 and 65535.") from error
    if not 1 <= port <= 65535:
        raise ValueError("PORT must be an integer between 1 and 65535.")
    return port


def main() -> None:
    try:
        port = parse_port(os.getenv("PORT", "8000"))
    except ValueError as error:
        raise SystemExit(str(error)) from error

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=port,
        workers=1,
        log_config=None,
        access_log=False,
    )


if __name__ == "__main__":
    main()
