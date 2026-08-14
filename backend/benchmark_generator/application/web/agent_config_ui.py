from __future__ import annotations

from copy import deepcopy

import streamlit as st

from benchmark_generator.application.shared.state import AppState
from benchmark_generator.application.web.api_client import APIError
from benchmark_generator.application.web.client import get_client


def _ensure_role_profile(content: dict, agent_name: str, role: str) -> str:
    agent = content["agents"][agent_name]
    current_name = agent["model_profile"]
    users = [
        name
        for name, fields in content["agents"].items()
        if fields["model_profile"] == current_name
    ]
    if len(users) == 1:
        return current_name
    target_name = f"{role}_model"
    suffix = 2
    while target_name in content["model_profiles"]:
        target_name = f"{role}_model_{suffix}"
        suffix += 1
    content["model_profiles"][target_name] = deepcopy(
        content["model_profiles"][current_name]
    )
    agent["model_profile"] = target_name
    return target_name


def _credential_options(catalog: dict, provider: str) -> list[str | None]:
    values: list[str | None] = [None]
    values.extend(
        item["ref"]
        for item in catalog["credentials"]
        if item["provider"] in {provider, "custom"}
    )
    return values


def _render_editor(config: dict, catalog: dict, state: AppState) -> None:
    draft_key = f"agent_config_draft_{config['id']}_{config['updated_at']}"
    if draft_key not in st.session_state:
        st.session_state[draft_key] = deepcopy(config["content"])
    draft = st.session_state[draft_key]

    role_meta = {item["id"]: item for item in catalog["roles"]}
    provider_meta = {item["id"]: item for item in catalog["providers"]}

    ordered_roles = [
        item["id"]
        for item in catalog["roles"]
        if item["id"] in draft["routing"]["static_assignments"]
    ]
    for role in ordered_roles:
        agent_name = draft["routing"]["static_assignments"][role]
        agent = draft["agents"][agent_name]
        profile_name = _ensure_role_profile(draft, agent_name, role)
        profile = draft["model_profiles"][profile_name]
        meta = role_meta.get(role, {"label": role, "description": ""})
        with st.expander(meta["label"], expanded=False):
            st.caption(meta["description"])
            st.caption(f"Agente `{agent_name}` · profile `{profile_name}`")
            provider_ids = list(provider_meta)
            current_provider = profile["provider"]
            provider = st.selectbox(
                "Provider",
                provider_ids,
                index=provider_ids.index(current_provider)
                if current_provider in provider_ids
                else 0,
                format_func=lambda value: provider_meta[value]["label"],
                key=f"{draft_key}_{role}_provider",
            )
            if provider != current_provider:
                profile_name = _ensure_role_profile(draft, agent_name, role)
                profile = draft["model_profiles"][profile_name]
                profile["provider"] = provider
                profile["credential_ref"] = None
            provider_info = provider_meta[provider]

            suggested = provider_meta[provider]["models"]
            model = st.selectbox(
                "Modelo",
                list(dict.fromkeys([profile["model"], *suggested])),
                key=f"{draft_key}_{role}_model",
                help="Modelos conhecidos aparecem primeiro; IDs já configurados são preservados.",
            )
            if model != profile["model"]:
                profile_name = _ensure_role_profile(draft, agent_name, role)
                profile = draft["model_profiles"][profile_name]
                profile["model"] = model

            credentials = _credential_options(catalog, provider)
            current_credential = profile.get("credential_ref")
            credential = st.selectbox(
                "Referência de credencial",
                credentials,
                index=credentials.index(current_credential)
                if current_credential in credentials
                else 0,
                format_func=lambda value: value or "Padrão do provider",
                key=f"{draft_key}_{role}_credential",
            )
            if credential != current_credential:
                profile_name = _ensure_role_profile(draft, agent_name, role)
                profile = draft["model_profiles"][profile_name]
                profile["credential_ref"] = credential

            effective_credential = credential or provider_info.get(
                "default_credential_ref"
            )
            if effective_credential:
                status = next(
                    (
                        item["status"]
                        for item in catalog["credentials"]
                        if item["ref"] == effective_credential
                    ),
                    "unknown_reference",
                )
                if status == "configured":
                    st.success(f"{effective_credential}: configurada.", icon="✅")
                else:
                    st.warning(
                        f"{effective_credential}: ausente no servidor. "
                        "Configure-a antes de usar.",
                        icon="⚠️",
                    )

            with st.expander("Execução avançada"):
                if provider_info["supports_temperature"]:
                    profile["temperature"] = st.number_input(
                        "Temperatura",
                        min_value=0.0,
                        max_value=2.0,
                        value=float(profile.get("temperature") or 0.0),
                        step=0.1,
                        key=f"{draft_key}_{role}_temperature",
                    )
                if provider_info["supports_custom_base_url"]:
                    profile["base_url"] = st.text_input(
                        "Base URL personalizada",
                        value=profile.get("base_url") or "",
                        placeholder="Use o endpoint padrão quando vazio",
                        key=f"{draft_key}_{role}_base_url",
                    ) or None
                profile["timeout_seconds"] = st.number_input(
                    "Timeout (segundos)",
                    min_value=1,
                    max_value=3600,
                    value=int(profile.get("timeout_seconds") or 300),
                    key=f"{draft_key}_{role}_timeout",
                )
                agent["max_attempts"] = st.number_input(
                    "Tentativas",
                    min_value=1,
                    max_value=10,
                    value=int(agent.get("max_attempts") or 1),
                    key=f"{draft_key}_{role}_attempts",
                )
                fallback_candidates = [
                    name
                    for name, candidate in draft["agents"].items()
                    if name != agent_name and candidate["role"] == role
                ]
                st.caption("Fallbacks")
                if not fallback_candidates:
                    st.caption(
                        "Nenhum agente alternativo desta responsabilidade "
                        "está configurado."
                    )
                for candidate_name in fallback_candidates:
                    selected = st.checkbox(
                        candidate_name,
                        value=candidate_name in agent.get("fallback_agents", []),
                        key=f"{draft_key}_{role}_fallback_{candidate_name}",
                    )
                    current = list(agent.get("fallback_agents", []))
                    if selected and candidate_name not in current:
                        current.append(candidate_name)
                    if not selected and candidate_name in current:
                        current.remove(candidate_name)
                    agent["fallback_agents"] = current

    st.divider()
    left, right = st.columns([1, 1])
    if left.button("Validar configuração", use_container_width=True):
        try:
            result = get_client().validate_agent_configuration(config["id"], draft)
        except APIError as exc:
            st.error(exc.message)
        else:
            if result["valid"]:
                st.success("Configuração válida.")
                for warning in result.get("warnings", []):
                    st.warning(warning["message"])
            else:
                for error in result["errors"]:
                    st.error(error["message"])

    if right.button("Salvar alterações", type="primary", use_container_width=True):
        try:
            get_client().save_agent_configuration(config["id"], draft)
        except APIError as exc:
            st.error(exc.message)
            return
        st.success("Configuração salva.")
        st.session_state.pop(draft_key, None)
        st.rerun()

    if state.is_connected:
        st.divider()
        st.markdown("#### Aplicar nesta sessão")
        try:
            applied = get_client().get_run_agent_configuration(state.run_id)
        except APIError as exc:
            st.error(exc.message)
            return
        st.caption(f"Em uso: {applied['name']}")
        if applied["id"] != config["id"]:
            if st.button("Usar esta configuração nesta sessão"):
                try:
                    result = get_client().apply_run_agent_configuration(
                        state.run_id, config["id"]
                    )
                except APIError as exc:
                    st.error(exc.message)
                else:
                    st.success(f"{result['name']} aplicada.")
                    st.rerun()
        else:
            st.success("Esta sessão já usa esta configuração.")


def render(state: AppState) -> None:
    st.subheader("Configurações de agentes")
    st.write(
        "Escolha como cada responsabilidade do pipeline trabalha. "
        "Credenciais permanecem no servidor; aqui aparecem apenas referências seguras."
    )
    client = get_client()
    try:
        configurations = client.list_agent_configurations()
        catalog = client.get_agent_catalog()
    except APIError as exc:
        st.error(exc.message)
        return

    if not configurations:
        st.info("Nenhuma configuração disponível.")
        return

    with st.container(border=True):
        selected_id = st.selectbox(
            "Configuração",
            [item["id"] for item in configurations],
            format_func=lambda value: next(
                item["name"] for item in configurations if item["id"] == value
            ),
        )
        selected_meta = next(item for item in configurations if item["id"] == selected_id)
        st.caption(selected_meta.get("description") or "Sem descrição.")
        col1, col2 = st.columns(2)
        if col1.button("Duplicar", use_container_width=True):
            try:
                client.duplicate_agent_configuration(selected_id)
            except APIError as exc:
                st.error(exc.message)
            else:
                st.rerun()
        with col2.popover("Nova configuração", use_container_width=True):
            with st.form("new_agent_configuration"):
                name = st.text_input("Nome")
                description = st.text_area("Descrição")
                create = st.form_submit_button("Criar a partir da padrão")
            if create and name:
                try:
                    client.create_agent_configuration(name, description or None)
                except APIError as exc:
                    st.error(exc.message)
                else:
                    st.rerun()

    try:
        config = client.get_agent_configuration(selected_id)
    except APIError as exc:
        st.error(exc.message)
        return
    _render_editor(config, catalog, state)
