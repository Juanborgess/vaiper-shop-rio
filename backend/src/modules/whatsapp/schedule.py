from datetime import datetime, time
from zoneinfo import ZoneInfo
from src.models import WhatsAppInstance
from src.modules.store.service import is_time_in_window, python_weekday_to_js_day

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


def _ref_sp(now: datetime | None = None) -> datetime:
    if now is None:
        return datetime.now(SAO_PAULO_TZ)
    if now.tzinfo is None:
        return now.replace(tzinfo=SAO_PAULO_TZ)
    return now.astimezone(SAO_PAULO_TZ)


def is_instance_store_open(inst: WhatsAppInstance, now: datetime | None = None) -> bool:
    """Determina se a loja fisica da instancia esta aberta no momento (horario de SP)."""
    ref_dt = _ref_sp(now)
    js_day = python_weekday_to_js_day(ref_dt)
    open_days = inst.open_days if inst.open_days is not None else [0, 1, 2, 3, 4, 5, 6]
    if js_day not in open_days:
        return False

    open_t = inst.open_time or time(11, 0)
    close_t = inst.close_time or time(23, 0)
    current_t = ref_dt.time().replace(second=0, microsecond=0)
    return is_time_in_window(current_t, open_t, close_t)


def is_in_custom_bot_window(
    bot_days: list[int] | None,
    start_time: time | None,
    end_time: time | None,
    now: datetime | None = None,
) -> bool:
    """Avalia janela personalizada do robo com suporte a virada de madrugada (ex: 22:30 -> 11:00)."""
    ref_dt = _ref_sp(now)
    js_day = python_weekday_to_js_day(ref_dt)
    days = bot_days if bot_days is not None else [0, 1, 2, 3, 4, 5, 6]
    start_t = start_time or time(23, 0)
    end_t = end_time or time(11, 0)
    current_t = ref_dt.time().replace(second=0, microsecond=0)

    if start_t <= end_t:
        return js_day in days and start_t <= current_t <= end_t

    # Janela cruza a meia-noite: parte inicial pertence ao dia atual; madrugada pertence ao turno de ontem.
    prev_day = (js_day - 1) % 7
    in_evening_part = (js_day in days) and (current_t >= start_t)
    in_overnight_part = (prev_day in days) and (current_t <= end_t)
    return in_evening_part or in_overnight_part


def should_bot_respond(inst: WhatsAppInstance, now: datetime | None = None) -> tuple[bool, str]:
    """Retorna (ativo, motivo) conforme chave geral, pausa global e modo de operacao."""
    if not inst.bot_enabled:
        return False, "bot_disabled"

    ref_dt = _ref_sp(now)
    if inst.global_paused:
        if inst.global_paused_until is None:
            return False, "global_paused"
        paused_until = _ref_sp(inst.global_paused_until)
        if ref_dt < paused_until:
            return False, "global_paused"

    mode = (inst.operation_mode or "OUT_OF_HOURS").upper()
    if mode == "ALWAYS_ON":
        return True, "always_on"

    if mode == "OUT_OF_HOURS":
        if is_instance_store_open(inst, ref_dt):
            return False, "store_is_open"
        return True, "out_of_hours"

    if mode == "CUSTOM_SCHEDULE":
        if is_in_custom_bot_window(inst.bot_days, inst.bot_start_time, inst.bot_end_time, ref_dt):
            return True, "custom_schedule_active"
        return False, "outside_custom_schedule"

    return False, f"unknown_mode:{mode}"
