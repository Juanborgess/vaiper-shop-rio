from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
import logging
import time
from typing import Any, Awaitable, Callable

logger = logging.getLogger(__name__)

FlushCallback = Callable[[str, str, list[dict[str, Any]]], Awaitable[None]]


@dataclass
class _PendingBatch:
    items: list[dict[str, Any]] = field(default_factory=list)
    task: asyncio.Task[None] | None = None


class MessageDebounceBuffer:
    """Agrupa mensagens consecutivas enviadas picadas pelo cliente em 1 unica rodada da IA."""

    def __init__(self, delay_seconds: float = 4.5, idempotency_ttl: float = 300.0) -> None:
        self.delay_seconds = delay_seconds
        self.idempotency_ttl = idempotency_ttl
        self._batches: dict[tuple[str, str], _PendingBatch] = {}
        self._seen_message_ids: dict[str, float] = {}

    def _cleanup_seen(self) -> None:
        now = time.monotonic()
        expired = [mid for mid, ts in self._seen_message_ids.items() if (now - ts) > self.idempotency_ttl]
        for mid in expired:
            self._seen_message_ids.pop(mid, None)

    def mark_if_new(self, message_id: str | None) -> bool:
        """Retorna True se message_id for novo (ou vazio); False se duplicado."""
        if not message_id:
            return True
        self._cleanup_seen()
        if message_id in self._seen_message_ids:
            return False
        self._seen_message_ids[message_id] = time.monotonic()
        return True

    async def enqueue(
        self,
        instance_name: str,
        phone: str,
        item: dict[str, Any],
        on_flush: FlushCallback,
        *,
        delay_override: float | None = None,
    ) -> bool:
        """Enfileira item com debounce e controle de idempotencia por message_id."""
        message_id = item.get("message_id")
        if not self.mark_if_new(message_id):
            return False

        key = (instance_name, phone)
        batch = self._batches.get(key)
        if batch is None:
            batch = _PendingBatch()
            self._batches[key] = batch

        batch.items.append(item)

        if batch.task is not None and not batch.task.done():
            batch.task.cancel()

        wait_time = self.delay_seconds if delay_override is None else delay_override

        async def _delayed_flush() -> None:
            try:
                if wait_time > 0:
                    await asyncio.sleep(wait_time)
                pending = self._batches.pop(key, None)
                if pending and pending.items:
                    await on_flush(instance_name, phone, pending.items)
            except asyncio.CancelledError:
                return
            except Exception as exc:
                logger.exception("Erro ao processar lote debounce (%s / %s): %s", instance_name, phone, exc)

        batch.task = asyncio.create_task(_delayed_flush())
        return True

    async def flush_all(self) -> None:
        tasks = [b.task for b in self._batches.values() if b.task is not None and not b.task.done()]
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)

    def clear(self) -> None:
        for batch in self._batches.values():
            if batch.task is not None and not batch.task.done():
                batch.task.cancel()
        self._batches.clear()
        self._seen_message_ids.clear()


debounce_buffer = MessageDebounceBuffer()
