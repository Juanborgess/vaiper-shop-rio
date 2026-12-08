from datetime import datetime, time
from zoneinfo import ZoneInfo
from src.models import ConfiguracaoLoja

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


def python_weekday_to_js_day(dt: datetime) -> int:
    # JS Date.getDay() maps Sunday=0 .. Saturday=6, matching configuracoes_loja.dias_funcionamento
    return (dt.weekday() + 1) % 7


def is_time_in_window(current: time, start: time, end: time) -> bool:
    if start <= end:
        return start <= current <= end
    return current >= start or current <= end


def is_store_currently_open(cfg: ConfiguracaoLoja | None, now: datetime | None = None) -> bool:
    if cfg is None:
        return True
    ref_dt = now.astimezone(SAO_PAULO_TZ) if now else datetime.now(SAO_PAULO_TZ)
    js_day = python_weekday_to_js_day(ref_dt)
    open_days = cfg.dias_funcionamento if cfg.dias_funcionamento is not None else [0, 1, 2, 3, 4, 5, 6]
    if js_day not in open_days:
        return False

    open_t = cfg.horario_abertura or time(11, 0)
    close_t = cfg.horario_fechamento or time(23, 0)
    current_t = ref_dt.time().replace(second=0, microsecond=0)
    return is_time_in_window(current_t, open_t, close_t)
