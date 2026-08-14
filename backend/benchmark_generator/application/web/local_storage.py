"""Browser localStorage fallback for session recovery.

``?run=<id>`` in the URL is the primary way a session survives a page
reload (see web_app.py). localStorage is a fallback for when the URL param
was lost entirely — the user closed the tab, or navigated away and typed
the bare URL back in. There is no return channel from a components.v1.html
snippet without a full custom component, so this is one-way: on a truly
fresh load (no ?run= in the URL), a tiny script checks localStorage and, if
it finds a saved run id, redirects the page to include it — a real reload,
picked up as a normal query param on the next script run.
"""

from __future__ import annotations

import streamlit.components.v1 as components

_STORAGE_KEY = "benchmark_run_id"


def persist_run_id(run_id: str) -> None:
    """Fire-and-forget: remember this run id for next time."""
    components.html(
        f"""
        <script>
            try {{ window.parent.localStorage.setItem("{_STORAGE_KEY}", "{run_id}"); }} catch (e) {{}}
        </script>
        """,
        height=0,
    )


def clear_run_id() -> None:
    components.html(
        f"""
        <script>
            try {{ window.parent.localStorage.removeItem("{_STORAGE_KEY}"); }} catch (e) {{}}
        </script>
        """,
        height=0,
    )


def redirect_to_saved_run_id() -> None:
    """If the URL has no ?run= but localStorage remembers one, reload with it."""
    components.html(
        f"""
        <script>
            try {{
                const url = new URL(window.parent.location.href);
                if (!url.searchParams.get("run")) {{
                    const saved = window.parent.localStorage.getItem("{_STORAGE_KEY}");
                    if (saved) {{
                        url.searchParams.set("run", saved);
                        window.parent.location.replace(url.toString());
                    }}
                }}
            }} catch (e) {{}}
        </script>
        """,
        height=0,
    )
