from __future__ import annotations

import asyncio
from datetime import datetime
import logging
from typing import Any
from zoneinfo import ZoneInfo
from sqlalchemy import select
from sqlalchemy.orm.attributes import flag_modified
from src.config.database import AsyncSessionLocal
from src.models import WhatsAppInstance, WhatsAppSession
from src.modules.orders.events import order_broker
from src.modules.whatsapp.client import EvolutionClient, evolution_client
from src.modules.whatsapp.evolution import MAX_HISTORY_MESSAGES
from src.modules.whatsapp.schedule import should_bot_respond

logger = logging.getLogger(__name__)
SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


class FollowUpScheduler:
    """Agenda um unico lembrete leve se o cliente parar no meio de um atendimento quase fechado."""

    def __init__(self) -> None:
        self._tasks: dict[tuple[str, str], asyncio.Task[None]] = {}

    def cancel(self, instance_name: str, phone: str) -> bool:
        key = (instance_name, phone)
        task = self._tasks.pop(key, None)
        if task is not None and not task.done():
            task.cancel()
            return True
        return False

    def has_pending(self, instance_name: str, phone: str) -> bool:
        task = self._tasks.get((instance_name, phone))
        return task is not None and not task.done()

    def schedule(
        self,
        instance_name: str,
        phone: str,
        *,
        delay_seconds: float,
        reply_jid: str | None = None,
        client: EvolutionClient | None = None,
    ) -> None:
        self.cancel(instance_name, phone)
        key = (instance_name, phone)

        async def _run_followup() -> None:
            try:
                if delay_seconds > 0:
                    await asyncio.sleep(delay_seconds)
                await self._send_if_still_waiting(
                    instance_name,
                    phone,
                    reply_jid=reply_jid,
                    client=client or evolution_client,
                )
            except asyncio.CancelledError:
                return
            except Exception as exc:
                logger.warning("Falha no follow-up automatico (%s / %s): %s", instance_name, phone, exc)
            finally:
                if self._tasks.get(key) is asyncio.current_task():
                    self._tasks.pop(key, None)

        self._tasks[key] = asyncio.create_task(_run_followup())

    async def _send_if_still_waiting(
        self,
        instance_name: str,
        phone: str,
        *,
        reply_jid: str | None,
        client: EvolutionClient,
    ) -> bool:
        async with AsyncSessionLocal() as db:
            inst = (
                await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.instance_name == instance_name))
            ).scalar_one_or_none()
            if inst is None or not inst.followup_enabled:
                return False

            now_sp = datetime.now(SAO_PAULO_TZ)
            bot_active, _ = should_bot_respond(inst, now_sp)
            if not bot_active:
                return False

            sess = (
                await db.execute(
                    select(WhatsAppSession).where(
                        WhatsAppSession.instance_id == inst.id,
                        WhatsAppSession.customer_phone == phone,
                    )
                )
            ).scalar_one_or_none()
            if sess is None or sess.handoff_active:
                return False

            hist = list(sess.messages_history or [])
            if not hist:
                return False

            last_entry = hist[-1]
            # So dispara se a ultima mensagem foi da IA (cliente nao respondeu ainda) e nao e ja um follow-up/fechamento
            if last_entry.get("role") != "assistant":
                return False
            if last_entry.get("is_followup"):
                return False
            last_txt = str(last_entry.get("text") or "").lower()
            if any(marker in last_txt for marker in ("numero do pedido", "pedido #", "pedido confirmado", "rastreio")):
                return False

            followup_msg = "Opa, ainda por ai? Se quiser continuar seu pedido ou tirar alguma duvida, e so mandar por aqui!"
            await client.send_text(instance_name, phone, followup_msg, reply_jid=reply_jid, show_typing=True)

            hist.append(
                {
                    "role": "assistant",
                    "text": followup_msg,
                    "is_audio": False,
                    "is_followup": True,
                    "timestamp": datetime.now(SAO_PAULO_TZ).isoformat(),
                    "message_id": None,
                }
            )
            sess.messages_history = hist[-MAX_HISTORY_MESSAGES:]
            sess.last_message_at = datetime.now(SAO_PAULO_TZ)
            flag_modified(sess, "messages_history")
            await db.commit()

            await order_broker.publish(
                "whatsapp_updated",
                {"store_slug": inst.store_slug, "kind": "followup", "phone": phone},
            )
            return True

    def clear_all(self) -> None:
        for task in list(self._tasks.values()):
            if not task.done():
                task.cancel()
        self._tasks.clear()


followup_scheduler = FollowUpScheduler()
