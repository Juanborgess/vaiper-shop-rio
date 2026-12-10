import hashlib
import time as time_mod
from typing import Any
import redis.asyncio as aioredis
from src.config.settings import get_settings

ANTI_ECHO_TTL_SECONDS = 45
IGNORED_JID_SUFFIXES = ("@g.us", "@broadcast", "@newsletter")
WRAPPER_KEYS = (
    "ephemeralMessage",
    "viewOnceMessage",
    "viewOnceMessageV2",
    "viewOnceMessageV2Extension",
    "editedMessage",
    "documentWithCaptionMessage",
)
PROTOCOL_ONLY_KEYS = {
    "protocolMessage",
    "senderKeyDistributionMessage",
    "reactionMessage",
    "encReactionMessage",
    "pollUpdateMessage",
}


def normalize_phone(raw: str | None) -> str:
    if not raw:
        return ""
    base = raw.split("@", 1)[0].split(":", 1)[0]
    digits = "".join(ch for ch in base if ch.isdigit())
    return digits


def _canonical_br_variants(phone: str) -> set[str]:
    digits = normalize_phone(phone)
    if not digits:
        return set()
    variants = {digits}
    no_cc = digits[2:] if digits.startswith("55") and len(digits) >= 12 else digits
    variants.add(no_cc)
    variants.add(f"55{no_cc}")
    # Trata diferenca de 9o digito no Brasil (DDD + 8 ou 9 digitos)
    if len(no_cc) in (10, 11):
        ddd = no_cc[:2]
        local8 = no_cc[-8:]
        variants.add(f"br:{ddd}:{local8}")
    return variants


def phones_match(phone_a: str | None, phone_b: str | None) -> bool:
    if not phone_a or not phone_b:
        return False
    vars_a = _canonical_br_variants(phone_a)
    vars_b = _canonical_br_variants(phone_b)
    return bool(vars_a & vars_b)


def is_phone_allowed_by_whitelist(phone: str, allowed_phones: list[str]) -> bool:
    """Se a whitelist local estiver configurada, aceita somente os numeros listados."""
    if not allowed_phones:
        return True
    if not phone:
        return False
    return any(phones_match(phone, allowed) for allowed in allowed_phones)


def is_ignored_jid(remote_jid: str | None, participant: str | None = None) -> bool:
    candidates = [remote_jid or "", participant or ""]
    for jid in candidates:
        lower = jid.lower().strip()
        if not lower:
            continue
        if lower == "status@broadcast" or lower.endswith(IGNORED_JID_SUFFIXES):
            return True
    return False


def extract_real_phone_and_jid(key: dict[str, Any], data: dict[str, Any]) -> tuple[str, str, bool]:
    """Extrai telefone real mesmo em payloads @lid usando remoteJidAlt / participantAlt / senderPn."""
    remote_jid = str(key.get("remoteJid") or data.get("remoteJid") or "").strip()
    participant = str(key.get("participant") or data.get("participant") or "").strip()

    if is_ignored_jid(remote_jid, participant) or not remote_jid:
        return "", remote_jid, True

    alt_candidates = [
        key.get("remoteJidAlt"),
        key.get("participantAlt"),
        data.get("senderPn"),
        data.get("participant"),
        remote_jid,
    ]

    chosen_jid = remote_jid
    phone = ""
    for cand in alt_candidates:
        if not cand:
            continue
        cand_str = str(cand).strip()
        if "@lid" in cand_str.lower() or is_ignored_jid(cand_str):
            continue
        digits = normalize_phone(cand_str)
        if digits:
            phone = digits
            chosen_jid = cand_str if "@" in cand_str else f"{digits}@s.whatsapp.net"
            break

    if not phone:
        # Fallback somente se @lid vier sem nenhum *Alt
        phone = normalize_phone(remote_jid)

    return phone, chosen_jid, False


def unwrap_message_content(message: dict[str, Any] | None) -> dict[str, Any]:
    """Desembrulha ephemeralMessage, viewOnceMessage*, editedMessage e wraps aninhados."""
    current = message or {}
    for _ in range(6):
        if not isinstance(current, dict):
            return {}
        unwrapped = None
        for key in WRAPPER_KEYS:
            wrapper = current.get(key)
            if isinstance(wrapper, dict) and isinstance(wrapper.get("message"), dict):
                unwrapped = wrapper["message"]
                break
        if unwrapped is None:
            break
        current = unwrapped
    return current if isinstance(current, dict) else {}


def extract_text_and_media(raw_message: dict[str, Any] | None) -> dict[str, Any]:
    msg = unwrap_message_content(raw_message)
    if not msg:
        return {"text": None, "is_audio": False, "is_image": False, "is_protocol_only": True, "message": {}}

    present_keys = set(msg.keys())
    if present_keys and present_keys.issubset(PROTOCOL_ONLY_KEYS):
        return {"text": None, "is_audio": False, "is_image": False, "is_protocol_only": True, "message": msg}

    text_val: str | None = None
    if isinstance(msg.get("conversation"), str):
        text_val = msg["conversation"]
    elif isinstance(msg.get("extendedTextMessage"), dict):
        text_val = msg["extendedTextMessage"].get("text")
    elif isinstance(msg.get("imageMessage"), dict):
        text_val = msg["imageMessage"].get("caption")
    elif isinstance(msg.get("documentMessage"), dict):
        text_val = msg["documentMessage"].get("caption")
    elif isinstance(msg.get("videoMessage"), dict):
        text_val = msg["videoMessage"].get("caption")
    elif isinstance(msg.get("buttonsResponseMessage"), dict):
        text_val = msg["buttonsResponseMessage"].get("selectedDisplayText")
    elif isinstance(msg.get("listResponseMessage"), dict):
        text_val = msg["listResponseMessage"].get("title")
    elif isinstance(msg.get("templateButtonReplyMessage"), dict):
        text_val = msg["templateButtonReplyMessage"].get("selectedDisplayText")

    is_audio = isinstance(msg.get("audioMessage"), dict)
    doc_msg = msg.get("documentMessage") if isinstance(msg.get("documentMessage"), dict) else None
    doc_mime = str((doc_msg or {}).get("mimetype") or "").lower()
    is_pdf_doc = bool(doc_msg and ("pdf" in doc_mime or str(doc_msg.get("fileName") or "").lower().endswith(".pdf")))
    is_image = isinstance(msg.get("imageMessage"), dict) or is_pdf_doc
    cleaned_text = text_val.strip() if isinstance(text_val, str) and text_val.strip() else None

    return {
        "text": cleaned_text,
        "is_audio": is_audio,
        "is_image": is_image,
        "is_protocol_only": cleaned_text is None and not is_audio and not is_image,
        "message": msg,
    }


def _normalize_echo_text(text: str | None) -> str:
    if not text:
        return ""
    return " ".join(text.strip().split())


class AntiEchoTracker:
    """Rastreia mensagens enviadas pela IA antes do POST na Evolution (TTL 45s) para evitar falso handoff."""

    def __init__(self, ttl_seconds: int = ANTI_ECHO_TTL_SECONDS) -> None:
        self.ttl_seconds = ttl_seconds
        self._memory_store: dict[str, float] = {}

    def _build_key(self, instance_name: str, phone: str, text: str) -> str:
        norm_phone = normalize_phone(phone)
        norm_text = _normalize_echo_text(text)
        digest = hashlib.sha256(norm_text.encode("utf-8")).hexdigest()[:24]
        return f"vaiper:anti_echo:{instance_name}:{norm_phone}:{digest}"

    def _cleanup_memory(self) -> None:
        now = time_mod.monotonic()
        expired = [k for k, exp in self._memory_store.items() if exp <= now]
        for k in expired:
            self._memory_store.pop(k, None)

    async def register_outgoing(self, instance_name: str, phone: str, text: str) -> None:
        norm_text = _normalize_echo_text(text)
        if not norm_text:
            return
        key = self._build_key(instance_name, phone, norm_text)
        self._cleanup_memory()
        self._memory_store[key] = time_mod.monotonic() + self.ttl_seconds

        settings = get_settings()
        client = None
        try:
            client = aioredis.from_url(settings.REDIS_URL, socket_connect_timeout=1.5, socket_timeout=1.5)
            await client.set(key, "1", ex=self.ttl_seconds)
        except Exception:
            pass
        finally:
            if client is not None:
                await client.aclose()

    async def consume_if_ai_echo(self, instance_name: str, phone: str, text: str | None) -> bool:
        norm_text = _normalize_echo_text(text)
        if not norm_text:
            # Ecos vazios ou recibos nunca devem pausar o robo
            return True

        key = self._build_key(instance_name, phone, norm_text)
        self._cleanup_memory()
        mem_exp = self._memory_store.get(key)
        if mem_exp and mem_exp > time_mod.monotonic():
            self._memory_store.pop(key, None)
            settings = get_settings()
            client = None
            try:
                client = aioredis.from_url(settings.REDIS_URL, socket_connect_timeout=1.5, socket_timeout=1.5)
                await client.delete(key)
            except Exception:
                pass
            finally:
                if client is not None:
                    await client.aclose()
            return True

        settings = get_settings()
        client = None
        try:
            client = aioredis.from_url(settings.REDIS_URL, socket_connect_timeout=1.5, socket_timeout=1.5)
            found = await client.get(key)
            if found:
                await client.delete(key)
                return True
        except Exception:
            pass
        finally:
            if client is not None:
                await client.aclose()

        return False


anti_echo_tracker = AntiEchoTracker()
