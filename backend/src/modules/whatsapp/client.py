from typing import Any
import httpx
from src.config.settings import Settings, get_settings
from src.modules.whatsapp.shield import anti_echo_tracker, normalize_phone

WEBHOOK_EVENTS = ["MESSAGES_UPSERT", "CONNECTION_UPDATE", "QRCODE_UPDATED"]


def normalize_connection_state(raw_state: str | None) -> str:
    val = (raw_state or "").strip().lower()
    if val in ("open", "connected"):
        return "connected"
    if val in ("connecting", "pairing", "qrcode"):
        return "connecting"
    return "disconnected"


class EvolutionClient:
    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    @property
    def base_url(self) -> str:
        return self.settings.EVOLUTION_SERVER_URL.rstrip("/")

    @property
    def headers(self) -> dict[str, str]:
        return {
            "apikey": self.settings.EVOLUTION_API_KEY,
            "Content-Type": "application/json",
        }

    def _http(self, timeout: float = 10.0) -> httpx.AsyncClient:
        # trust_env=False evita que HTTP_PROXY do ambiente intercepte chamadas locais ao container Evolution
        return httpx.AsyncClient(timeout=timeout, trust_env=False)

    async def fetch_instances(self) -> list[dict[str, Any]]:
        async with self._http(8.0) as client:
            resp = await client.get(f"{self.base_url}/instance/fetchInstances", headers=self.headers)
            resp.raise_for_status()
            data = resp.json()
            return data if isinstance(data, list) else []

    async def get_connection_state(self, instance_name: str) -> tuple[str, str | None]:
        """Retorna (status_normalizado, owner_jid_ou_none)."""
        try:
            instances = await self.fetch_instances()
            for item in instances:
                name = item.get("name") or (item.get("instance") or {}).get("instanceName")
                if name == instance_name:
                    raw_state = item.get("connectionStatus") or (item.get("instance") or {}).get("state")
                    owner_jid = item.get("ownerJid") or (item.get("instance") or {}).get("owner")
                    return normalize_connection_state(raw_state), owner_jid
        except Exception:
            pass

        async with self._http(6.0) as client:
            resp = await client.get(
                f"{self.base_url}/instance/connectionState/{instance_name}",
                headers=self.headers,
            )
            if resp.status_code == 404:
                return "disconnected", None
            resp.raise_for_status()
            payload = resp.json()
            inst_obj = payload.get("instance") if isinstance(payload, dict) else {}
            raw_state = (inst_obj or {}).get("state") or (payload.get("state") if isinstance(payload, dict) else None)
            return normalize_connection_state(raw_state), None

    async def create_instance(self, instance_name: str) -> dict[str, Any]:
        payload = {
            "instanceName": instance_name,
            "integration": "WHATSAPP-BAILEYS",
            "qrcode": True,
            "rejectCall": False,
            "groupsIgnore": True,
            "alwaysOnline": False,
            "readMessages": False,
            "readStatus": False,
        }
        async with self._http(12.0) as client:
            resp = await client.post(
                f"{self.base_url}/instance/create",
                headers=self.headers,
                json=payload,
            )
            if resp.status_code in (400, 403, 409) and "already" in resp.text.lower():
                return {"already_exists": True}
            resp.raise_for_status()
            return resp.json()

    async def set_webhook(self, instance_name: str) -> dict[str, Any]:
        payload = {
            "webhook": {
                "enabled": True,
                "url": self.settings.APP_PUBLIC_WEBHOOK_URL,
                "webhookByEvents": False,
                "webhookBase64": False,
                "headers": {
                    "x-webhook-secret": self.settings.EVOLUTION_WEBHOOK_SECRET,
                },
                "events": WEBHOOK_EVENTS,
            }
        }
        async with self._http(8.0) as client:
            resp = await client.post(
                f"{self.base_url}/webhook/set/{instance_name}",
                headers=self.headers,
                json=payload,
            )
            resp.raise_for_status()
            return resp.json()

    async def ensure_instance_and_webhook(self, instance_name: str) -> None:
        instances = await self.fetch_instances()
        exists = any(
            (item.get("name") or (item.get("instance") or {}).get("instanceName")) == instance_name
            for item in instances
        )
        if not exists:
            await self.create_instance(instance_name)
        await self.set_webhook(instance_name)

    async def connect_qrcode(self, instance_name: str) -> dict[str, Any]:
        await self.ensure_instance_and_webhook(instance_name)
        async with self._http(15.0) as client:
            resp = await client.get(
                f"{self.base_url}/instance/connect/{instance_name}",
                headers=self.headers,
            )
            resp.raise_for_status()
            return resp.json()

    async def restart_instance(self, instance_name: str) -> dict[str, Any]:
        async with self._http(10.0) as client:
            resp = await client.post(
                f"{self.base_url}/instance/restart/{instance_name}",
                headers=self.headers,
            )
            if resp.status_code in (404, 405):
                resp = await client.put(
                    f"{self.base_url}/instance/restart/{instance_name}",
                    headers=self.headers,
                )
            resp.raise_for_status()
            return resp.json() if resp.content else {"restarted": True}

    async def logout_instance(self, instance_name: str) -> dict[str, Any]:
        async with self._http(10.0) as client:
            resp = await client.delete(
                f"{self.base_url}/instance/logout/{instance_name}",
                headers=self.headers,
            )
            if resp.status_code == 404:
                return {"disconnected": True}
            resp.raise_for_status()
            return resp.json() if resp.content else {"disconnected": True}

    async def send_presence(
        self,
        instance_name: str,
        remote_jid: str,
        presence: str = "composing",
        delay_ms: int = 1200,
    ) -> None:
        async with self._http(5.0) as client:
            try:
                await client.post(
                    f"{self.base_url}/chat/sendPresence/{instance_name}",
                    headers=self.headers,
                    json={"number": remote_jid, "delay": delay_ms, "presence": presence},
                )
            except Exception:
                # Presenca e best-effort; falha nao pode impedir a resposta
                pass

    async def send_text(
        self,
        instance_name: str,
        phone: str,
        text: str,
        reply_jid: str | None = None,
        show_typing: bool = True,
    ) -> dict[str, Any]:
        """Envia texto com presenca 'digitando...' e registro Anti-Eco antes do POST HTTP."""
        target_phone = normalize_phone(phone or reply_jid)
        target_jid = reply_jid or target_phone

        # Registra anti-eco ANTES da chamada HTTP para blindar race condition do webhook fromMe
        await anti_echo_tracker.register_outgoing(instance_name, target_phone, text)

        if show_typing and target_jid:
            await self.send_presence(instance_name, target_jid, presence="composing", delay_ms=1200)

        async with self._http(12.0) as client:
            resp = await client.post(
                f"{self.base_url}/message/sendText/{instance_name}",
                headers=self.headers,
                json={"number": target_jid, "text": text},
            )
            resp.raise_for_status()
            return resp.json()

    async def download_media_base64(
        self,
        instance_name: str,
        message_payload: dict[str, Any],
    ) -> tuple[str | None, str]:
        """Baixa midia (ex.: audio PTT) em base64 da Evolution API v2.3.8."""
        async with self._http(20.0) as client:
            resp = await client.post(
                f"{self.base_url}/chat/getBase64FromMediaMessage/{instance_name}",
                headers=self.headers,
                json={"message": message_payload, "convertToMp4": False},
            )
            resp.raise_for_status()
            data = resp.json() if resp.content else {}
            b64_data = data.get("base64") or (data.get("data") or {}).get("base64")
            mimetype = data.get("mimetype") or (data.get("data") or {}).get("mimetype") or "audio/ogg"
            return (str(b64_data) if b64_data else None), str(mimetype)


evolution_client = EvolutionClient()
