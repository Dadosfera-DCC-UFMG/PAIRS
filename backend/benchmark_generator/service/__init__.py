"""Headless application services, shared by the web UI and the future API."""

from benchmark_generator.service.pipeline_service import PipelineService, RunContext

__all__ = ["PipelineService", "RunContext"]
