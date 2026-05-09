"""Web UI (Streamlit) for the benchmark generation pipeline."""

from __future__ import annotations

from typing import Callable

import streamlit as st
from pairs.application.shared.state import AppState

from pairs.application.web.steps import (
    step1,
    step2,
    step3,
    step4,
    step5,
)


def _init_state() -> AppState:
    if "app_state" not in st.session_state:
        st.session_state.app_state = AppState()
    if "ui_step" not in st.session_state:
        st.session_state.ui_step = 1

    state = st.session_state.app_state
    if state.persona_repo is not None and not state.personas:
        state.persona_repo.load()

    return st.session_state.app_state


def render() -> None:
    st.set_page_config(page_title="PAIRS – Geração de Benchmark", layout="wide")
    st.title("PAIRS – Geração de Benchmark")

    state = _init_state()
    step = st.session_state.ui_step
    steps: dict[int, Callable[[AppState], None]] = {
        1: step1.render,
        2: step2.render,
        3: step3.render,
        4: step4.render,
        5: step5.render,
    }

    if step in steps: steps[step](state)


if __name__ == "__main__":
    render()
