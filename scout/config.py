"""Central config and tunable thresholds (each one is justified in WRITEUP.md)."""
import os

from dotenv import load_dotenv

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
ADZUNA_APP_ID = os.getenv("ADZUNA_APP_ID", "")
ADZUNA_APP_KEY = os.getenv("ADZUNA_APP_KEY", "")
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
TELEGRAM_WEBHOOK_SECRET = os.getenv("TELEGRAM_WEBHOOK_SECRET", "").strip()
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()

MODEL_SMART = os.getenv("MODEL_SMART", "gpt-4.1")
MODEL_FAST = os.getenv("MODEL_FAST", "gpt-4.1-mini")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")

# Failure injection for demos/tests: "429", "timeout", "empty" or ""
SIMULATE = os.getenv("SCOUT_SIMULATE", "").strip().lower()

# Agent thresholds
MIN_POSTINGS = 30          # "enough postings" routing threshold
MAX_BROADEN_RETRIES = 2    # spec: at most twice
MAX_CLARIFY_ROUNDS = 2     # after this, proceed on stated assumptions
RESULTS_PER_PAGE = 50      # Adzuna max
MAX_POSTINGS = 300         # cost/quota cap per run
MAX_TOOL_CALLS_PER_FETCH = 8
BATCH_SIZE = 50            # postings per LLM analysis batch (Send fan-out)
MIN_SALARIES_FOR_STATS = 5

# Confidence: posting count behind an insight
CONF_HIGH = 30
CONF_MEDIUM = 10

# Deterministic country hints, used when the LLM did not supply a country
COUNTRY_HINTS = {
    "in": ["india", "bangalore", "bengaluru", "mumbai", "delhi", "noida", "gurgaon", "gurugram",
           "hyderabad", "chennai", "pune", "kolkata", "ahmedabad", "jaipur", "kochi"],
    "us": ["usa", "united states", "texas", "california", "new york", "austin", "houston", "dallas",
           "seattle", "chicago", "boston", "san francisco", "florida", "washington"],
    "gb": ["uk", "united kingdom", "england", "london", "manchester", "birmingham", "scotland", "edinburgh"],
    "ca": ["canada", "toronto", "vancouver", "montreal"],
    "au": ["australia", "sydney", "melbourne"],
    "de": ["germany", "berlin", "munich"], "sg": ["singapore"], "fr": ["france", "paris"],
}


def guess_country(location: str) -> str | None:
    loc = (location or "").lower()
    for code, words in COUNTRY_HINTS.items():
        if any(w in loc for w in words):
            return code
    return None


# Adzuna-supported countries -> currency
ADZUNA_COUNTRIES = {
    "gb": "GBP", "us": "USD", "at": "EUR", "au": "AUD", "be": "EUR", "br": "BRL",
    "ca": "CAD", "ch": "CHF", "de": "EUR", "es": "EUR", "fr": "EUR", "in": "INR",
    "it": "EUR", "mx": "MXN", "nl": "EUR", "nz": "NZD", "pl": "PLN", "sg": "SGD",
    "za": "ZAR",
}
