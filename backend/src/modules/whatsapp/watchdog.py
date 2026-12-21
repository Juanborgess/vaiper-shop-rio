import asyncio
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from sqlalchemy import select
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.models import WhatsAppInstance
from src.modules.push.service import schedule_push_notification
from src.modules.whatsapp.client import EvolutionClient, evolution_client

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


class EvolutionConnectionWatchdog:
    """Monitora as instancias da Evolution API e reinicia sockets presos em 'connecting'."""

    def __init__(self, client: EvolutionClient | None = None) -> None:
        self.client = client or evolution_client
        self._connecting_since: dict[str, datetime] = {}
        self._manual_disconnected: set[str] = set()
        self._auth_failed: set[str] = set()
        self._task: asyncio.Task | None = None
        self._stop_event = asyncio.Event()

    def mark_manual_disconnect(self, instance_name: str) -> None:
        self._manual_disconnected.add(instance_name)
        self._connecting_since.pop(instance_name, None)

    def clear_manual_flags(self, instance_name: str) -> None:
        self._manual_disconnected.discard(instance_name)
        self._auth_failed.discard(instance_name)

    def record_connection_event(
        self,
        instance_name: str,
        normalized_status: str,
        status_reason: int | str | None = None,
        now: datetime | None = None,
    ) -> None:
        ref_now = now or datetime.now(SAO_PAULO_TZ)
        if str(status_reason) == "401" or str(status_reason).lower() == "loggedout":
            self._auth_failed.add(instance_name)
            self._connecting_since.pop(instance_name, None)
            return

        if normalized_status == "connected":
            self.clear_manual_flags(instance_name)
            self._connecting_since.pop(instance_name, None)
        elif normalized_status == "connecting":
            self._connecting_since.setdefault(instance_name, ref_now)
        else:
            self._connecting_since.pop(instance_name, None)

    async def check_once(self, now: datetime | None = None, stuck_seconds: int | None = None) -> dict[str, str]:
        """Executa uma varredura unica nas instancias cadastradas. Retorna acoes tomadas por instance_name."""
        settings = get_settings()
        threshold = stuck_seconds if stuck_seconds is not None else settings.WATCHDOG_STUCK_SECONDS
        ref_now = now or datetime.now(SAO_PAULO_TZ)
        actions: dict[str, str] = {}

        async with AsyncSessionLocal() as db:
            instances = (await db.execute(select(WhatsAppInstance))).scalars().all()
            for inst in instances:
                name = inst.instance_name
                if name in self._manual_disconnected:
                    actions[name] = "skipped_manual_disconnect"
                    continue
                if name in self._auth_failed:
                    actions[name] = "skipped_auth_401"
                    continue

                try:
                    live_state, owner_jid = await self.client.get_connection_state(name)
                except Exception:
                    actions[name] = "evolution_unreachable"
                    continue

                changed = False
                if inst.last_connection_status != live_state:
                    inst.last_connection_status = live_state
                    changed = True
                if owner_jid and "@lid" not in owner_jid:
                    digits = "".join(ch for ch in owner_jid.split("@", 1)[0] if ch.isdigit())
                    if digits and inst.owner_phone != digits:
                        inst.owner_phone = digits
                        changed = True

                if live_state == "connecting":
                    started_at = self._connecting_since.setdefault(name, ref_now)
                    if (ref_now - started_at) >= timedelta(seconds=threshold):
                        try:
                            await self.client.restart_instance(name)
                            self._connecting_since[name] = ref_now
                            actions[name] = "restarted_stuck_connecting"
                        except Exception:
                            actions[name] = "restart_failed"
                    else:
                        actions[name] = "connecting_within_grace"
                elif live_state == "connected":
                    self._connecting_since.pop(name, None)
                    actions[name] = "healthy"
                else:
                    self._connecting_since.pop(name, None)
                    actions[name] = "disconnected"
                    if changed:
                        schedule_push_notification(
                            event_type="whatsapp_alert",
                            title=f"WhatsApp Desconectado ({inst.display_name})",
                            body="O robô perdeu conexão com o WhatsApp. Verifique no painel.",
                            url="/admin/whatsapp",
                            tag=f"vaiper-wa-down-{inst.store_slug}",
                            throttle_key=f"wa_alert:{inst.store_slug}",
                            throttle_seconds=900,
                        )

                if changed:
                    await db.commit()

        return actions

    async def _loop(self) -> None:
        settings = get_settings()
        interval = max(5, settings.WATCHDOG_INTERVAL_SECONDS)
        while not self._stop_event.is_set():
            try:
                await self.check_once()
            except Exception:
                pass
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=interval)
            except asyncio.TimeoutError:
                continue

    def start(self) -> None:
        if self._task is None or self._task.done():
            self._stop_event.clear()
            self._task = asyncio.create_task(self._loop(), name="evolution_watchdog")

    async def stop(self) -> None:
        self._stop_event.set()
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None


watchdog = EvolutionConnectionWatchdog()
