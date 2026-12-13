"""Checkpointer + long-term Store. Postgres (Neon) when DATABASE_URL is set,
in-memory otherwise so the repo runs with just API keys."""
from functools import lru_cache

from scout import config


@lru_cache(maxsize=1)
def get_persistence():
    if config.DATABASE_URL:
        from langgraph.checkpoint.postgres import PostgresSaver
        from langgraph.store.postgres import PostgresStore
        from psycopg_pool import ConnectionPool

        # check= tests each connection before use, so ones the server closed while idle are replaced.
        pool = ConnectionPool(config.DATABASE_URL, max_size=5, check=ConnectionPool.check_connection,
                              kwargs={"autocommit": True, "prepare_threshold": 0})
        saver, store = PostgresSaver(pool), PostgresStore(pool)
        saver.setup()
        store.setup()
        return saver, store
    from langgraph.checkpoint.memory import MemorySaver
    from langgraph.store.memory import InMemoryStore
    return MemorySaver(), InMemoryStore()
