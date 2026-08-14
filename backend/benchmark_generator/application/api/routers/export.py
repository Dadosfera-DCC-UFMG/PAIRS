from __future__ import annotations

from fastapi import APIRouter, Depends

from benchmark_generator.application.api.dependencies import get_service
from benchmark_generator.service import PipelineService

router = APIRouter(prefix="/runs/{run_id}/export", tags=["export"])


@router.get("")
def export_benchmark(
    run_id: str,
    include_rejected: bool = False,
    service: PipelineService = Depends(get_service),
) -> list[dict]:
    """Download the benchmark JSON. Reads persisted state directly — no live
    connection needed, so this works even for a run nobody has resumed yet."""
    return service.export_benchmark(run_id, include_rejected=include_rejected)
