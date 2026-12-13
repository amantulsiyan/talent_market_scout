"""Tests always use in-memory persistence, even if .env sets DATABASE_URL."""
from scout import config
from scout.persistence import get_persistence

config.DATABASE_URL = ""
get_persistence.cache_clear()
