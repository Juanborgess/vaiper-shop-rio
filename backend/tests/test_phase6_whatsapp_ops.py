from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any
import uuid
from zoneinfo import ZoneInfo
import pytest
from langchain_core.messages import AIMessage, BaseMessage
from sqlalchemy import delete, select
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.models import Motoboy, Pedido, WhatsAppInstance, WhatsAppSession
from src.modules.ai.followup import FollowUpScheduler
from src.modules.ai.responder import has_unanswered_recent_user_messages, trigger_resume_catchup
from src.modules.whatsapp.client import EvolutionClient
from src.modules.whatsapp.evolution import process_evolution_webhook
from src.modules.whatsapp.notifications import notify_order_status_whatsapp
from src.modules.whatsapp.schedule import should_bot_respond

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


class FakeEvolutionClient(EvolutionClient):
    def __init__(self) -> None:
        super().__init__()
        self.sent_messages: list[dict[str, Any]] = []

    async def send_text(
        self,
        instance_name: str,
        phone: str,
        text: str,
        reply_jid: str | None = None,
        show_typing: bool = True,
    ) -> dict[str, Any]:
        self.sent_messages.append({"instance": instance_name, "phone": phone, "text": text})
        return {"ok": True}

    async def send_presence(self, *args: Any, **kwargs: Any) -> None:
        return None


class FakeChatModel:
    def __init__(self, reply: str) -> None:
        self.reply = reply
        self.calls: int = 0

    def bind_tools(self, _tools: list[Any]) -> "FakeChatModel":
        return self

    async def ainvoke(self, _messages: list[BaseMessage]) -> AIMessage:
        self.calls += 1
        return AIMessage(content=self.reply)


@pytest.mark.asyncio
async def test_handoff_preserves_memory_and_resume_catchup_replies_without_duplication():
    """Mensagens do humano e cliente durante handoff ficam salvas; ao retomar (< 45 min), responde contextualizado."""
    test_phone = "5521967122042"
    fake_evo = FakeEvolutionClient()
    fake_llm = FakeChatModel("Beleza! Troquei para Menta e anotei seu CEP 22441-014.")
    settings = get_settings()

    orig_state: dict[str, Any] = {}
    try:
        async with AsyncSessionLocal() as db:
            inst = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            orig_state = {
                "bot_enabled": inst.bot_enabled,
                "operation_mode": inst.operation_mode,
                "global_paused": inst.global_paused,
                "global_paused_until": inst.global_paused_until,
            }
            inst.bot_enabled = True
            inst.operation_mode = "ALWAYS_ON"
            inst.global_paused = False
            inst.global_paused_until = None
            await db.execute(
                delete(WhatsAppSession).where(
                    WhatsAppSession.instance_id == inst.id,
                    WhatsAppSession.customer_phone == test_phone,
                )
            )
            await db.commit()

            # 1. Humano envia mensagem (fromMe=True) -> ativa handoff e salva no historico
            res_human = await process_evolution_webhook(
                {
                    "event": "messages.upsert",
                    "instance": inst.instance_name,
                    "data": {
                        "key": {"id": "p6_h1", "fromMe": True, "remoteJid": f"{test_phone}@s.whatsapp.net"},
                        "message": {"conversation": "Opa, sou o Jonathan, ja te atendo"},
                    },
                },
                db,
                settings=settings,
                client=fake_evo,
            )
            assert res_human["results"][0]["action"] == "handoff_activated_by_human"

            # 2. Cliente envia 2 mensagens enquanto handoff esta ativo -> salvas no historico sem disparar IA
            for idx, txt in enumerate(("troca pra menta", "meu cep e 22441-014"), start=1):
                res_u = await process_evolution_webhook(
                    {
                        "event": "messages.upsert",
                        "instance": inst.instance_name,
                        "data": {
                            "key": {"id": f"p6_u{idx}", "fromMe": False, "remoteJid": f"{test_phone}@s.whatsapp.net"},
                            "pushName": "Juan Teste",
                            "message": {"conversation": txt},
                        },
                    },
                    db,
                    settings=settings,
                    client=fake_evo,
                )
                assert res_u["results"][0]["action"] == "skipped_handoff_active"

            sess = (
                await db.execute(
                    select(WhatsAppSession).where(
                        WhatsAppSession.instance_id == inst.id,
                        WhatsAppSession.customer_phone == test_phone,
                    )
                )
            ).scalar_one()
            assert len(sess.messages_history) == 3
            assert sess.messages_history[0]["role"] == "human_agent"
            assert sess.messages_history[1]["text"] == "troca pra menta"
            assert sess.messages_history[2]["text"] == "meu cep e 22441-014"

            # 3. Retoma robo e dispara auto-resposta contextualizada (< 45 min)
            sess.handoff_active = False
            sess.handoff_until = None
            await db.commit()

        replied = await trigger_resume_catchup(
            inst.instance_name,
            test_phone,
            max_age_minutes=45,
            client=fake_evo,
            settings=settings,
            chat_model=fake_llm,
        )
        assert replied is True
        assert fake_llm.calls == 1
        assert len(fake_evo.sent_messages) == 1
        assert "Menta" in fake_evo.sent_messages[0]["text"]

        # 4. Chamar catchup de novo nao duplica resposta
        replied_again = await trigger_resume_catchup(
            inst.instance_name,
            test_phone,
            max_age_minutes=45,
            client=fake_evo,
            settings=settings,
            chat_model=fake_llm,
        )
        assert replied_again is False
        assert fake_llm.calls == 1

        # 5. Mensagem mais antiga que 45 min nao dispara catchup
        old_ts = (datetime.now(SAO_PAULO_TZ) - timedelta(minutes=60)).isoformat()
        assert has_unanswered_recent_user_messages([{"role": "user", "text": "oi", "timestamp": old_ts}], max_age_minutes=45) == []
    finally:
        async with AsyncSessionLocal() as db:
            inst = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            for k, v in orig_state.items():
                setattr(inst, k, v)
            await db.execute(
                delete(WhatsAppSession).where(
                    WhatsAppSession.instance_id == inst.id,
                    WhatsAppSession.customer_phone == test_phone,
                )
            )
            await db.commit()


@pytest.mark.asyncio
async def test_global_pause_timed_and_expiry():
    """Pausa global temporizada bloqueia enquanto ativa e libera ao expirar ou religar."""
    now_sp = datetime.now(SAO_PAULO_TZ)
    inst = WhatsAppInstance(
        store_slug="vaiper",
        display_name="Vaiper",
        instance_name="vaiper-shop-rio",
        bot_enabled=True,
        operation_mode="ALWAYS_ON",
        global_paused=True,
        global_paused_until=now_sp + timedelta(minutes=30),
    )
    active, reason = should_bot_respond(inst, now_sp)
    assert active is False
    assert reason == "global_paused"

    # Apos expirar os 30 min -> volta a responder automaticamente
    active_after, _ = should_bot_respond(inst, now_sp + timedelta(minutes=31))
    assert active_after is True

    # Religar imediatamente
    inst.global_paused = False
    inst.global_paused_until = None
    active_now, _ = should_bot_respond(inst, now_sp)
    assert active_now is True


@pytest.mark.asyncio
async def test_followup_cancels_on_reply_and_fires_when_idle():
    """Follow-up cancela se cliente responder antes do timer e envia 1x se ficar sem resposta."""
    test_phone = "5521998820001"
    fake_evo = FakeEvolutionClient()
    scheduler = FollowUpScheduler()
    orig_state: dict[str, Any] = {}

    try:
        async with AsyncSessionLocal() as db:
            inst = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            orig_state = {
                "bot_enabled": inst.bot_enabled,
                "operation_mode": inst.operation_mode,
                "global_paused": inst.global_paused,
                "followup_enabled": inst.followup_enabled,
            }
            inst.bot_enabled = True
            inst.operation_mode = "ALWAYS_ON"
            inst.global_paused = False
            inst.followup_enabled = True
            sess = WhatsAppSession(
                instance_id=inst.id,
                customer_phone=test_phone,
                customer_name="Teste Followup",
                messages_history=[
                    {"role": "user", "text": "Quero Ignite V155", "timestamp": datetime.now(SAO_PAULO_TZ).isoformat()},
                    {"role": "assistant", "text": "Qual sabor voce prefere?", "timestamp": datetime.now(SAO_PAULO_TZ).isoformat()},
                ],
            )
            db.add(sess)
            await db.commit()

        # 1. Agenda e cancela antes de disparar -> zero mensagens enviadas
        scheduler.schedule(inst.instance_name, test_phone, delay_seconds=0.3, client=fake_evo)
        assert scheduler.has_pending(inst.instance_name, test_phone) is True
        assert scheduler.cancel(inst.instance_name, test_phone) is True
        await asyncio.sleep(0.35)
        assert len(fake_evo.sent_messages) == 0

        # 2. Agenda e deixa expirar -> envia 1 lembrete leve
        scheduler.schedule(inst.instance_name, test_phone, delay_seconds=0.1, client=fake_evo)
        await asyncio.sleep(0.25)
        assert len(fake_evo.sent_messages) == 1
        assert "continuar seu pedido" in fake_evo.sent_messages[0]["text"].lower()
    finally:
        scheduler.clear_all()
        async with AsyncSessionLocal() as db:
            inst = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            for k, v in orig_state.items():
                setattr(inst, k, v)
            await db.execute(delete(WhatsAppSession).where(WhatsAppSession.customer_phone == test_phone))
            await db.commit()


@pytest.mark.asyncio
async def test_order_status_whatsapp_notification_with_motoboy_and_toggle():
    """Notifica cliente em PREPARANDO e SAIU_ENTREGA (com nome do motoboy), respeitando toggle notify_status_updates."""
    test_phone = "5521967122042"
    fake_evo = FakeEvolutionClient()
    created_order_id: uuid.UUID | None = None
    created_mb_id: uuid.UUID | None = None
    orig_notify = True

    try:
        async with AsyncSessionLocal() as db:
            inst = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            orig_notify = inst.notify_status_updates
            inst.notify_status_updates = True

            mb = Motoboy(nome="Carlos Motoboy", telefone="21999990000", ativo=True)
            db.add(mb)
            await db.flush()
            created_mb_id = mb.id

            pedido = Pedido(
                cliente_nome="Juan Borges",
                cliente_telefone=test_phone,
                bairro="Pechincha",
                endereco_completo="Rua Mirataia 181",
                metodo_pagamento="PIX",
                subtotal=Decimal("185.00"),
                taxa_entrega=Decimal("30.00"),
                desconto=Decimal("0.00"),
                total=Decimal("215.00"),
                status="PREPARANDO",
                origem="WHATSAPP_IA",
                loja_codigo="vaiper",
                motoboy_id=mb.id,
            )
            db.add(pedido)
            await db.commit()
            await db.refresh(pedido)
            created_order_id = pedido.id

            # 1. PREPARANDO -> envia notificacao
            res_prep = await notify_order_status_whatsapp(
                db, pedido, client=fake_evo, bypass_connection_check=True
            )
            assert res_prep["sent"] is True
            assert "preparo" in str(res_prep["text"]).lower()

            # 2. SAIU_ENTREGA com motoboy -> inclui nome do motoboy
            pedido.status = "SAIU_ENTREGA"
            pedido.motoboy = mb
            res_out = await notify_order_status_whatsapp(
                db, pedido, client=fake_evo, bypass_connection_check=True
            )
            assert res_out["sent"] is True
            assert "Carlos Motoboy" in str(res_out["text"])

            # 3. Toggle desligado -> nao envia
            inst.notify_status_updates = False
            await db.commit()
            res_off = await notify_order_status_whatsapp(
                db, pedido, client=fake_evo, bypass_connection_check=True
            )
            assert res_off["sent"] is False
            assert res_off["reason"] == "notifications_disabled"
    finally:
        async with AsyncSessionLocal() as db:
            inst = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            inst.notify_status_updates = orig_notify
            if created_order_id:
                await db.execute(delete(Pedido).where(Pedido.id == created_order_id))
            if created_mb_id:
                await db.execute(delete(Motoboy).where(Motoboy.id == created_mb_id))
            await db.commit()
