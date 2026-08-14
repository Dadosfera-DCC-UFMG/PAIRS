"""Coerce a URL path segment into a BenchmarkIdentifier.

``parse_benchmark_identifier`` (domain) expects an int already parsed or a
UUID string — it can't tell "7" the string from "7" meant as an int. Path
params always arrive as strings, so try int first and fall back to UUID.
"""

from __future__ import annotations

from uuid import UUID

from fastapi import HTTPException

from benchmark_generator.domain.models import BenchmarkIdentifier


def parse_path_identifier(raw: str) -> BenchmarkIdentifier:
    try:
        return int(raw)
    except ValueError:
        pass
    try:
        return UUID(raw)
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Invalid id: {raw!r}") from None
