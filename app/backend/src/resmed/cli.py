"""``resmed`` console script: serve the API (and the built frontend) with uvicorn."""

from __future__ import annotations

import argparse

import uvicorn


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="resmed", description="Serve the ResMed sleep analyzer API"
    )
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--reload", action="store_true", help="auto-reload on code changes (dev)")
    args = parser.parse_args()
    uvicorn.run(
        "resmed.main:app_from_env",
        factory=True,
        host=args.host,
        port=args.port,
        reload=args.reload,
    )
