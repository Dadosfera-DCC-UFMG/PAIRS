"""Generate the API's OpenAPI schema as a static JSON file.

Pulls the schema straight from the live FastAPI app object (``app.openapi()``)
so it can never drift from the actual routes/models — no separate spec to
hand-maintain. Run after any change to routers/schemas in ``application/api``.

Usage: ``poetry run openapi`` (writes docs/openapi.json) or
``python -m benchmark_generator.application.api.export_openapi [output_path]``.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from benchmark_generator.application.api.app import app
from benchmark_generator.util import in_repo

# docs/ lives at the repository root, one level above the backend package.
DEFAULT_OUTPUT = in_repo("docs", "openapi.json")


def generate(output_path: Path = DEFAULT_OUTPUT) -> Path:
    schema = app.openapi()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(schema, indent=2, ensure_ascii=False) + "\n")
    return output_path


def main() -> None:
    output_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OUTPUT
    path = generate(output_path)
    print(f"OpenAPI schema written to {path}")


if __name__ == "__main__":
    main()
