"""LLM access with a fallback chain.

primary tier -> retry with the validation error -> other OpenAI tier -> Groq (optional).
Raises LLMUnavailable if all fail; callers degrade deterministically.
"""
import logging
from typing import Literal, TypeVar

from langchain_core.messages import BaseMessage, HumanMessage
from langchain_openai import ChatOpenAI
from pydantic import BaseModel

from scout import config

log = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)
Tier = Literal["smart", "fast"]


class LLMUnavailable(RuntimeError):
    pass


def chat(tier: Tier, **kw) -> ChatOpenAI:
    model = config.MODEL_SMART if tier == "smart" else config.MODEL_FAST
    return ChatOpenAI(model=model, temperature=0, timeout=90, max_retries=2, **kw)


def _groq():
    if not config.GROQ_API_KEY:
        return None
    from langchain_groq import ChatGroq
    return ChatGroq(model=config.GROQ_MODEL, temperature=0, timeout=60, max_retries=1)


def _candidates(tier: Tier):
    """Lazy (name, factory) pairs; construction errors are handled like call errors."""
    other: Tier = "fast" if tier == "smart" else "smart"
    yield f"openai:{tier}", lambda: chat(tier)
    yield f"openai:{tier}:retry", lambda: chat(tier)
    yield f"openai:{other}", lambda: chat(other)
    if config.GROQ_API_KEY:
        yield "groq", _groq


def structured(schema: type[T], messages: list[BaseMessage], tier: Tier = "fast",
               notes: list[str] | None = None) -> T:
    """Call the model for a Pydantic object, walking the fallback chain."""
    last_err: Exception | None = None
    msgs = list(messages)
    for name, factory in _candidates(tier):
        try:
            model = factory()
            if last_err is not None:
                msgs = list(messages) + [HumanMessage(
                    f"Your previous answer failed validation: {str(last_err)[:500]}. "
                    "Return only valid output for the schema.")]
            out = model.with_structured_output(schema).invoke(msgs)
            if out is None:
                raise ValueError("model returned no structured output")
            if name != f"openai:{tier}" and notes is not None:
                notes.append(f"{schema.__name__}: succeeded on fallback '{name}' after: {last_err}")
            return out
        except Exception as e:  # noqa: BLE001 - any provider/validation failure moves down the chain
            log.warning("LLM %s failed for %s: %s", name, schema.__name__, e)
            last_err = e
    raise LLMUnavailable(f"All models failed for {schema.__name__}: {last_err}")
