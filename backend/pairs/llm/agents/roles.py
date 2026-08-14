from enum import Enum


class AgentRole(str, Enum):
    """Identifies an LLM responsibility semantically, not by generator class.

    Keeping this decoupled from concrete generator classes means config
    referencing a role stays valid even if generators are renamed or
    reorganized.
    """

    SQL_DESIGNER = "sql_designer"
    PERSONA_WRITER = "persona_writer"
    PARAPHRASER = "paraphraser"
    SQL_ALIGNER = "sql_aligner"
    SQL_REPAIRER = "sql_repairer"
    QUESTION_DESIGNER = "question_designer"
    QUESTION_TO_SQL = "question_to_sql"
