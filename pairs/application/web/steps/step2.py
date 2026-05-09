import streamlit as st
from pairs.application.shared.state import AppState
from pairs.domain.models import Persona


def render(state: AppState) -> None:
    st.subheader("Etapa 2/5 - Geração de SQLs")

    # Dificuldades
    with st.container(border=True):
        st.markdown("#### Quantidade de SQLs por Dificuldade")
        c1, c2, c3 = st.columns(3)
        simple = c1.number_input("Simples",  min_value=0, value=state.difficulties["simple"])
        medium = c2.number_input("Moderado", min_value=0, value=state.difficulties["medium"])
        hard   = c3.number_input("Difícil",  min_value=0, value=state.difficulties["hard"])
        state.difficulties = {"simple": int(simple), "medium": int(medium), "hard": int(hard)}

    # Navegação
    c_back, _, c_go = st.columns([1, 4, 1])
    if c_back.button("Voltar", icon=":material/arrow_back:"):
        st.session_state.ui_step = 1
        st.rerun()

    if c_go.button("Avançar", icon=":material/arrow_forward:"):
        # if not state.personas:
        #     st.warning("Adicione ao menos uma persona antes de gerar.")
        #     return
        with st.spinner("Gerando SQLs..."):
            try:
                state.manager.generate_initial_sql_queries(
                    dataset=state.dataset,
                    difficulties=state.difficulties,
                    append=False,
                )
                state.manager.save_sql_queries(state.sql_repo)
                st.session_state.ui_step = 3
                st.rerun()
            except Exception as exc:
                st.error(f"Erro ao gerar SQLs: {exc}")