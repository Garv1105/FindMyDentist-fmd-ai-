from redis.asyncio import Redis

from app.core.config import get_settings


def _make_redis() -> Redis:
    settings = get_settings()
    if settings.app_env == "local":
        try:
            import fakeredis
            return fakeredis.aioredis.FakeRedis(decode_responses=True)
        except ImportError:
            pass
    return Redis.from_url(
        settings.redis_url,
        decode_responses=True,
        socket_connect_timeout=10,
        socket_timeout=10,
    )


redis: Redis = _make_redis()
