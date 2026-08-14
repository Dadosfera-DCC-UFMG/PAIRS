"""Process-wide APIClient singleton for the Streamlit app.

Kept separate from api_client.py so that module stays framework-agnostic
(and unit-testable without Streamlit installed/running).
"""

from __future__ import annotations

import streamlit as st

from benchmark_generator.application.web.api_client import APIClient


@st.cache_resource
def get_client() -> APIClient:
    return APIClient()
