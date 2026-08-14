from typing import Protocol


class CredentialResolver(Protocol):
    def resolve(self, credential_ref: str | None, provider: str) -> str | None:
        """Resolve a logical credential reference to a real secret.

        `credential_ref` is never a secret itself — it's a name like
        "openai_default" that a deployment maps to an env var (or a vault
        entry, in future implementations). `None` means "no explicit
        reference; use the provider's conventional default."
        """
        ...
