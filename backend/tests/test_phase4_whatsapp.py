from datetime import datetime, time, timedelta
from unittest.mock import AsyncMock
from zoneinfo import ZoneInfo
import httpx
from sqlalchemy import delete, select
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.main import create_app
from src.models import WhatsAppInstance, WhatsAppSession
from src.modules.whatsapp.evolution import process_evolution_webhook
from src.modules.whatsapp.schedule import should_bot_respond
from src.modules.whatsapp.shield import (
    anti_echo_tracker,
    extract_real_phone_and_jid,
    extract_text_and_media,
)
from src.modules.whatsapp.watchdog import EvolutionConnectionWatchdog

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


async def _cleanup_test_sessions(phones: list[str]) -> None:
    async with AsyncSessionLocal() as session:
        await session.execute(delete(WhatsAppSession).where(WhatsAppSession.customer_phone.in_(phones)))
        await session.commit()


def test_shield_lid_ephemeral_and_view_once_extraction():
    # @lid com remoteJidAlt deve resolver telefone real
    phone, reply_jid, ignored = extract_real_phone_and_jid(
        {
            "remoteJid": "12345678901234@lid",
            "remoteJidAlt": "5521967122042@s.whatsapp.net",
            "fromMe": False,
        },
        {},
    )
    assert not ignored
    assert phone == "5521967122042"
    assert reply_jid == "5521967122042@s.whatsapp.net"

    # @g.us e status@broadcast devem ser descartados
    _, _, grp_ignored = extract_real_phone_and_jid({"remoteJid": "120363000000@g.us"}, {})
    _, _, st_ignored = extract_real_phone_and_jid({"remoteJid": "status@broadcast"}, {})
    assert grp_ignored is True
    assert st_ignored is True

    # ephemeralMessage -> viewOnceMessageV2 -> text e audio
    wrapped_text = {
        "ephemeralMessage": {
            "message": {
                "viewOnceMessageV2": {
                    "message": {
                        "extendedTextMessage": {"text": "Tem Ignite V80 de uva?"},
                    }
                }
            }
        }
    }
    parsed = extract_text_and_media(wrapped_text)
    assert parsed["text"] == "Tem Ignite V80 de uva?"
    assert parsed["is_audio"] is False
    assert parsed["is_protocol_only"] is False

    wrapped_audio = {
        "ephemeralMessage": {
            "message": {
                "audioMessage": {"mimetype": "audio/ogg; codecs=opus", "seconds": 4},
            }
        }
    }
    parsed_audio = extract_text_and_media(wrapped_audio)
    assert parsed_audio["is_audio"] is True
    assert parsed_audio["is_protocol_only"] is False


def test_schedule_rules_and_midnight_crossover():
    inst = WhatsAppInstance(
        store_slug="vaiper",
        display_name="Vaiper Shop Rio",
        instance_name="vaiper-shop-rio",
        bot_enabled=True,
        operation_mode="OUT_OF_HOURS",
        open_days=[0, 1, 2, 3, 4, 5, 6],
        open_time=time(11, 0),
        close_time=time(23, 0),
        bot_days=[1, 2, 3, 4, 5],  # Seg(1) a Sex(5)
        bot_start_time=time(22, 30),
        bot_end_time=time(11, 0),
    )

    # OUT_OF_HOURS: 15:00 (loja aberta) => robo quieto; 02:30 (loja fechada) => robo responde
    tue_1500 = datetime(2026, 12, 8, 15, 0, tzinfo=SAO_PAULO_TZ)  # Terca
    wed_0230 = datetime(2026, 12, 9, 2, 30, tzinfo=SAO_PAULO_TZ)  # Quarta madrugada
    assert should_bot_respond(inst, tue_1500) == (False, "store_is_open")
    assert should_bot_respond(inst, wed_0230) == (True, "out_of_hours")

    # CUSTOM_SCHEDULE cruzando meia-noite (22:30 -> 11:00) em dias uteis [1..5]
    inst.operation_mode = "CUSTOM_SCHEDULE"
    tue_2330 = datetime(2026, 12, 8, 23, 30, tzinfo=SAO_PAULO_TZ)  # Terca noite
    wed_0200 = datetime(2026, 12, 9, 2, 0, tzinfo=SAO_PAULO_TZ)   # Madrugada de Quarta (turno de Terca)
    sun_0200 = datetime(2026, 12, 13, 2, 0, tzinfo=SAO_PAULO_TZ)  # Domingo madrugada (Sabado 6 desmarcado)
    tue_1400 = datetime(2026, 12, 8, 14, 0, tzinfo=SAO_PAULO_TZ)
    assert should_bot_respond(inst, tue_2330)[0] is True
    assert should_bot_respond(inst, wed_0200)[0] is True
    assert should_bot_respond(inst, sun_0200)[0] is False
    assert should_bot_respond(inst, tue_1400)[0] is False

    # ALWAYS_ON
    inst.operation_mode = "ALWAYS_ON"
    assert should_bot_respond(inst, tue_1400) == (True, "always_on")


async def test_webhook_security_whitelist_anti_echo_and_store_isolation():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    settings = get_settings()

    # 1. Segredo invalido no endpoint publico -> 401
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        bad = await client.post(
            "/api/webhooks/evolution",
            json={"event": "MESSAGES_UPSERT", "instance": "vaiper-shop-rio"},
            headers={"x-webhook-secret": "wrong_secret"},
        )
        assert bad.status_code == 401

    test_allowed_phone = "5521967122042"
    test_blocked_phone = "5521999990000"
    await _cleanup_test_sessions([test_allowed_phone, test_blocked_phone])

    try:
        async with AsyncSessionLocal() as db:
            # Ativa temporariamente as duas instancias em ALWAYS_ON dentro da sessao de teste
            vaiper = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            stig = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "stig"))).scalar_one()
            orig_vaiper = (vaiper.bot_enabled, vaiper.operation_mode, vaiper.handoff_phone, vaiper.owner_phone, vaiper.global_paused)
            orig_stig = (stig.bot_enabled, stig.operation_mode, stig.handoff_phone, stig.owner_phone, stig.global_paused)

            vaiper.bot_enabled = True
            vaiper.operation_mode = "ALWAYS_ON"
            vaiper.global_paused = False
            vaiper.handoff_phone = "5521988887777"
            stig.bot_enabled = True
            stig.operation_mode = "ALWAYS_ON"
            stig.global_paused = False
            await db.commit()

            dispatched_calls: list[tuple[str, str, str | None]] = []

            async def fake_ai(inst, sess, ctx):
                dispatched_calls.append((inst.store_slug, sess.customer_phone, ctx["text"]))

            # 2. Numero fora da whitelist deve ser descartado antes de criar sessao ou chamar IA
            res_blocked = await process_evolution_webhook(
                {
                    "event": "MESSAGES_UPSERT",
                    "instance": "vaiper-shop-rio",
                    "data": {
                        "key": {"id": "msg_blk_1", "remoteJid": f"{test_blocked_phone}@s.whatsapp.net", "fromMe": False},
                        "message": {"conversation": "Oi"},
                    },
                },
                db,
                settings=settings,
                ai_responder=fake_ai,
            )
            assert res_blocked["results"][0]["action"] == "ignored_not_in_whitelist"
            blk_sess = (
                await db.execute(select(WhatsAppSession).where(WhatsAppSession.customer_phone == test_blocked_phone))
            ).scalar_one_or_none()
            assert blk_sess is None

            # 3. Grupo @g.us deve ser descartado
            res_group = await process_evolution_webhook(
                {
                    "event": "MESSAGES_UPSERT",
                    "instance": "vaiper-shop-rio",
                    "data": {
                        "key": {"id": "msg_grp_1", "remoteJid": "120363000111@g.us", "fromMe": False},
                        "message": {"conversation": "Fala galera"},
                    },
                },
                db,
                settings=settings,
                ai_responder=fake_ai,
            )
            assert res_group["results"][0]["action"] == "ignored_jid_or_group"

            # 4. Numero autorizado via @lid + ephemeral deve funcionar em 'vaiper' e idempotencia ignora repetido
            lid_payload = {
                "event": "MESSAGES_UPSERT",
                "instance": "vaiper-shop-rio",
                "data": {
                    "key": {
                        "id": "msg_ok_1",
                        "remoteJid": "99887766554433@lid",
                        "remoteJidAlt": f"{test_allowed_phone}@s.whatsapp.net",
                        "fromMe": False,
                    },
                    "pushName": "Juan Teste",
                    "message": {"ephemeralMessage": {"message": {"conversation": "Tem pod ignite?"}}},
                },
            }
            res_ok = await process_evolution_webhook(lid_payload, db, settings=settings, ai_responder=fake_ai)
            assert res_ok["results"][0]["action"] == "dispatched_to_ai"
            assert dispatched_calls[-1] == ("vaiper", test_allowed_phone, "Tem pod ignite?")

            res_dup = await process_evolution_webhook(lid_payload, db, settings=settings, ai_responder=fake_ai)
            assert res_dup["results"][0]["action"] == "ignored_duplicate_message_id"

            # 5. Anti-Eco fromMe: resposta da propria IA nao ativa handoff
            await anti_echo_tracker.register_outgoing("vaiper-shop-rio", test_allowed_phone, "Temos sim! Qual sabor?")
            res_echo = await process_evolution_webhook(
                {
                    "event": "MESSAGES_UPSERT",
                    "instance": "vaiper-shop-rio",
                    "data": {
                        "key": {"id": "msg_echo_1", "remoteJid": f"{test_allowed_phone}@s.whatsapp.net", "fromMe": True},
                        "message": {"conversation": "Temos sim!  Qual sabor?"},
                    },
                },
                db,
                settings=settings,
                ai_responder=fake_ai,
            )
            assert res_echo["results"][0]["action"] == "ignored_ai_echo"

            # 6. Intervencao humana real (fromMe=True sem registro) ativa handoff
            res_human = await process_evolution_webhook(
                {
                    "event": "MESSAGES_UPSERT",
                    "instance": "vaiper-shop-rio",
                    "data": {
                        "key": {"id": "msg_hum_1", "remoteJid": f"{test_allowed_phone}@s.whatsapp.net", "fromMe": True},
                        "message": {"conversation": "Oi! Sou o atendente humano assumindo aqui."},
                    },
                },
                db,
                settings=settings,
                ai_responder=fake_ai,
            )
            assert res_human["results"][0]["action"] == "handoff_activated_by_human"

            # Nova msg do cliente na Vaiper fica muda por causa do handoff...
            res_after_handoff = await process_evolution_webhook(
                {
                    "event": "MESSAGES_UPSERT",
                    "instance": "vaiper-shop-rio",
                    "data": {
                        "key": {"id": "msg_ok_2", "remoteJid": f"{test_allowed_phone}@s.whatsapp.net", "fromMe": False},
                        "message": {"conversation": "Beleza, quanto fica o frete?"},
                    },
                },
                db,
                settings=settings,
                ai_responder=fake_ai,
            )
            assert res_after_handoff["results"][0]["action"] == "skipped_handoff_active"

            # 7. ...MAS na Stig Vape (instancia separada), o mesmo telefone e isolado e continua respondendo!
            res_stig = await process_evolution_webhook(
                {
                    "event": "MESSAGES_UPSERT",
                    "instance": "stig-vape-rio",
                    "data": {
                        "key": {"id": "msg_stig_1", "remoteJid": f"{test_allowed_phone}@s.whatsapp.net", "fromMe": False},
                        "message": {"conversation": "Quero pedir na Stig"},
                    },
                },
                db,
                settings=settings,
                ai_responder=fake_ai,
            )
            assert res_stig["results"][0]["action"] == "dispatched_to_ai"
            assert dispatched_calls[-1] == ("stig", test_allowed_phone, "Quero pedir na Stig")

            # Restaura configs originais
            vaiper.bot_enabled, vaiper.operation_mode, vaiper.handoff_phone, vaiper.owner_phone, vaiper.global_paused = orig_vaiper
            stig.bot_enabled, stig.operation_mode, stig.handoff_phone, stig.owner_phone, stig.global_paused = orig_stig
            await db.commit()
    finally:
        await _cleanup_test_sessions([test_allowed_phone, test_blocked_phone])


async def test_watchdog_restarts_stuck_connecting_and_respects_manual_401():
    async with AsyncSessionLocal() as session:
        rows = (await session.execute(select(WhatsAppInstance))).scalars().all()
        saved = {r.instance_name: (r.last_connection_status, r.owner_phone) for r in rows}

    fake_client = AsyncMock()
    # Vaiper presa em connecting; Stig conectada
    async def mock_state(name: str):
        if name == "vaiper-shop-rio":
            return "connecting", None
        return "connected", "5521967765666@s.whatsapp.net"

    fake_client.get_connection_state = AsyncMock(side_effect=mock_state)
    fake_client.restart_instance = AsyncMock(return_value={"restarted": True})

    wd = EvolutionConnectionWatchdog(client=fake_client)
    t0 = datetime(2026, 12, 8, 12, 0, 0, tzinfo=SAO_PAULO_TZ)

    try:
        # Primeira verificacao: dentro do periodo de tolerancia
        act1 = await wd.check_once(now=t0, stuck_seconds=45)
        assert act1["vaiper-shop-rio"] == "connecting_within_grace"
        assert act1["stig-vape-rio"] == "healthy"
        assert fake_client.restart_instance.call_count == 0

        # Apos 50 segundos presa em connecting: deve reiniciar!
        act2 = await wd.check_once(now=t0 + timedelta(seconds=50), stuck_seconds=45)
        assert act2["vaiper-shop-rio"] == "restarted_stuck_connecting"
        fake_client.restart_instance.assert_called_once_with("vaiper-shop-rio")

        # Erro 401/loggedOut: watchdog deve respeitar e nao ficar reiniciando em loop
        wd.record_connection_event("vaiper-shop-rio", "disconnected", status_reason=401, now=t0)
        act3 = await wd.check_once(now=t0 + timedelta(seconds=120), stuck_seconds=45)
        assert act3["vaiper-shop-rio"] == "skipped_auth_401"

        # Desconexao manual na Stig: watchdog tambem deve respeitar
        wd.mark_manual_disconnect("stig-vape-rio")
        act4 = await wd.check_once(now=t0 + timedelta(seconds=120), stuck_seconds=45)
        assert act4["stig-vape-rio"] == "skipped_manual_disconnect"
    finally:
        async with AsyncSessionLocal() as session:
            rows = (await session.execute(select(WhatsAppInstance))).scalars().all()
            for r in rows:
                if r.instance_name in saved:
                    r.last_connection_status, r.owner_phone = saved[r.instance_name]
            await session.commit()


async def test_admin_whatsapp_endpoints_and_schedule_persistence():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    settings = get_settings()

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        login = await client.post(
            "/api/auth/login",
            json={"email": settings.ADMIN_SEED_EMAIL, "password": settings.ADMIN_SEED_PASSWORD},
        )
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        listed = await client.get("/api/admin/whatsapp/instances?refresh_live=false", headers=headers)
        assert listed.status_code == 200
        slugs = {item["store_slug"] for item in listed.json()}
        assert slugs == {"vaiper", "stig"}

        # Atualiza configuracoes da Stig (modo personalizado + madrugada + Pix)
        upd = await client.put(
            "/api/admin/whatsapp/stig/settings",
            headers=headers,
            json={
                "bot_enabled": True,
                "operation_mode": "CUSTOM_SCHEDULE",
                "bot_days": [0, 5, 6],
                "bot_start_time": "22:30:00",
                "bot_end_time": "11:00:00",
                "pix_key": "pix-stig@test.com",
            },
        )
        assert upd.status_code == 200
        data = upd.json()
        assert data["bot_days"] == [0, 5, 6]
        assert data["operation_mode"] == "CUSTOM_SCHEDULE"
        assert data["pix_key"] == "pix-stig@test.com"

        # Toggle global pause e restaura estado limpo
        paused = await client.post("/api/admin/whatsapp/stig/toggle-global-pause", headers=headers)
        assert paused.status_code == 200
        assert paused.json()["global_paused"] is True

        unpaused = await client.post("/api/admin/whatsapp/stig/toggle-global-pause", headers=headers)
        assert unpaused.status_code == 200
        assert unpaused.json()["global_paused"] is False

        restore = await client.put(
            "/api/admin/whatsapp/stig/settings",
            headers=headers,
            json={
                "bot_enabled": False,
                "operation_mode": "OUT_OF_HOURS",
                "bot_days": [0, 1, 2, 3, 4, 5, 6],
                "bot_start_time": "23:00:00",
                "bot_end_time": "11:00:00",
                "pix_key": "21967085812",
            },
        )
        assert restore.status_code == 200
