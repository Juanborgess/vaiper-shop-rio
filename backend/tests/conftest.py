import pytest
from src.config.database import engine
from src.middlewares.rate_limit import limiter


@pytest.fixture(autouse=True)
async def dispose_engine_after_test():
    limiter._storage.reset()
    yield
    limiter._storage.reset()
    await engine.dispose()
