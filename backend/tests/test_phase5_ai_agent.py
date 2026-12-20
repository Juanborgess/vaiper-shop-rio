from __future__ import annotations

import asyncio
import base64
from datetime import time
from decimal import Decimal
import json
from types import SimpleNamespace
from typing import Any
import uuid
import pytest
from langchain_core.messages import AIMessage, BaseMessage
from sqlalchemy import delete, select
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.models import ConfiguracaoLoja, ItemPedido, Pedido, Produto, WhatsAppInstance, WhatsAppSession
from src.modules.ai.agent_graph import run_sales_agent
from src.modules.ai.audio_processor import VAPE_PHONETIC_PROMPT, download_and_transcribe_whatsapp_audio
from src.modules.ai.debounce import MessageDebounceBuffer
from src.modules.ai.tools import AgentToolContext, build_agent_tools
from src.modules.ai.web_specs import _MEMORY_SPEC_CACHE


class FakeEvolutionClient:
    def __init__(self) -> None:
        self.sent_messages: list[dict[str, Any]] = []
        self.audio_b64: str = base64.b64encode(b"OggS-fake-audio-bytes").decode("ascii")

    async def send_text(
        self,
        instance_name: str,
        phone: str,
        text: str,
        reply_jid: str | None = None,
        show_typing: bool = True,
    ) -> dict[str, Any]:
        self.sent_messages.append(
            {
                "instance_name": instance_name,
                "phone": phone,
                "text": text,
                "reply_jid": reply_jid,
                "show_typing": show_typing,
            }
        )
        return {"sent": True}

    async def download_media_base64(
        self,
        instance_name: str,
        message_payload: dict[str, Any],
    ) -> tuple[str | None, str]:
        return self.audio_b64, "audio/ogg"


class ScriptedChatModel:
    """Mock deterministico de ChatModel compativel com LangGraph bind_tools/ainvoke."""

    def __init__(self, responses: list[AIMessage]) -> None:
        self._responses = list(responses)
        self.calls: list[list[BaseMessage]] = []

    def bind_tools(self, _tools: list[Any]) -> "ScriptedChatModel":
        return self

    async def ainvoke(self, messages: list[BaseMessage]) -> AIMessage:
        self.calls.append(messages)
        if not self._responses:
            return AIMessage(content="Tudo certo!")
        return self._responses.pop(0)


async def _cleanup_orders_and_sessions(order_ids: list[uuid.UUID], phones: list[str]) -> None:
    async with AsyncSessionLocal() as db:
        for oid in order_ids:
            await db.execute(delete(ItemPedido).where(ItemPedido.pedido_id == oid))
            await db.execute(delete(Pedido).where(Pedido.id == oid))
        if phones:
            await db.execute(delete(WhatsAppSession).where(WhatsAppSession.customer_phone.in_(phones)))
        await db.commit()


async def test_debounce_groups_burst_messages_and_enforces_idempotency():
    buf = MessageDebounceBuffer(delay_seconds=0.12)
    flushed: list[tuple[str, str, list[dict[str, Any]]]] = []

    async def on_flush(inst: str, phone: str, items: list[dict[str, Any]]) -> None:
        flushed.append((inst, phone, items))

    assert await buf.enqueue("vaiper-shop-rio", "5521967122042", {"message_id": "m1", "text": "Opa"}, on_flush)
    assert await buf.enqueue("vaiper-shop-rio", "5521967122042", {"message_id": "m2", "text": "tem ignite?"}, on_flush)
    # Reenvio do mesmo message_id deve ser descartado
    assert not await buf.enqueue("vaiper-shop-rio", "5521967122042", {"message_id": "m2", "text": "tem ignite?"}, on_flush)
    assert await buf.enqueue("vaiper-shop-rio", "5521967122042", {"message_id": "m3", "text": "uva ice"}, on_flush)
    assert await buf.enqueue("vaiper-shop-rio", "5521967122042", {"message_id": "m4", "text": "pro Leblon"}, on_flush)

    await asyncio.sleep(0.25)
    assert len(flushed) == 1
    assert [item["text"] for item in flushed[0][2]] == ["Opa", "tem ignite?", "uva ice", "pro Leblon"]


async def test_audio_transcription_with_vape_phonetic_prompt(monkeypatch):
    fake_evo = FakeEvolutionClient()
    captured_data: dict[str, Any] = {}

    async def fake_transcribe(audio_bytes: bytes, mimetype: str = "audio/ogg", *, settings=None) -> str:
        captured_data["size"] = len(audio_bytes)
        captured_data["mimetype"] = mimetype
        captured_data["prompt"] = VAPE_PHONETIC_PROMPT
        return "Quero um Ignite V155 uva ice pro Leblon"

    monkeypatch.setattr("src.modules.ai.audio_processor.transcribe_audio_bytes", fake_transcribe)

    text = await download_and_transcribe_whatsapp_audio(
        "vaiper-shop-rio",
        {"key": {"id": "aud_1"}, "message": {"audioMessage": {"ptt": True}}},
        client=fake_evo,
    )
    assert "Ignite V155" in text
    assert "Leblon" in text
    assert captured_data["size"] > 0
    assert "Ignite" in captured_data["prompt"]
    assert "Leblon" in captured_data["prompt"]


async def test_langgraph_full_sale_vaiper_and_stig_isolation_and_scheduled():
    test_phone = "5521967129991"
    created_order_ids: list[uuid.UUID] = []
    fake_evo = FakeEvolutionClient()
    settings = get_settings()

    try:
        async with AsyncSessionLocal() as db:
            # Pega um produto ativo com variacao ativa real no banco
            prod = (
                await db.execute(
                    select(Produto)
                    .where(Produto.ativo.is_(True), Produto.variacoes.isnot(None))
                    .order_by(Produto.ordem.asc())
                )
            ).scalars().all()
            target_prod = next(
                (
                    p
                    for p in prod
                    if isinstance(p.variacoes, list)
                    and p.variacoes
                    and any(o.get("ativo", True) for o in (p.variacoes[0].get("opcoes") or []))
                    and float(p.valor_promocional or p.valor) >= 50.0
                ),
                None,
            )
            assert target_prod is not None
            grp = target_prod.variacoes[0]
            opt = next(o for o in grp["opcoes"] if o.get("ativo", True))

            vaiper = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            stig = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "stig"))).scalar_one()
            orig_stig = (stig.open_days, stig.open_time, stig.close_time, stig.handoff_phone, stig.order_routing_mode)

            # 1. Venda completa VAIPER via grafo LangGraph (agent -> tools -> agent)
            sess_vaiper = WhatsAppSession(
                instance_id=vaiper.id,
                customer_phone=test_phone,
                customer_name="Cliente Teste IA",
                messages_history=[{"role": "user", "text": "Confirmo o pedido!", "is_audio": False}],
            )
            db.add(sess_vaiper)
            await db.flush()

            ctx_vaiper = AgentToolContext(
                db=db,
                instance=vaiper,
                session=sess_vaiper,
                customer_phone=test_phone,
                client=fake_evo,
                settings=settings,
            )

            scripted_llm = ScriptedChatModel(
                [
                    AIMessage(
                        content="",
                        tool_calls=[
                            {
                                "id": "call_preview_1",
                                "name": "calculate_order_preview",
                                "args": {
                                    "items": [
                                        {
                                            "produto_id": str(target_prod.id),
                                            "quantidade": 1,
                                            "variacoes": [
                                                {
                                                    "grupo_nome": grp["titulo"],
                                                    "opcoes": [{"id": opt["id"], "nome": opt["nome"], "quantidade": 1}],
                                                }
                                            ],
                                        }
                                    ],
                                    "neighborhood": "Leblon",
                                },
                            }
                        ],
                    ),
                    AIMessage(
                        content="",
                        tool_calls=[
                            {
                                "id": "call_create_1",
                                "name": "create_confirmed_order",
                                "args": {
                                    "customer_name": "Cliente Teste IA",
                                    "neighborhood": "Leblon",
                                    "full_address": "Rua Ataulfo de Paiva, 100 - Apto 301",
                                    "payment_method": "PIX",
                                    "items": [
                                        {
                                            "produto_id": str(target_prod.id),
                                            "quantidade": 1,
                                            "variacoes": [
                                                {
                                                    "grupo_nome": grp["titulo"],
                                                    "opcoes": [{"id": opt["id"], "nome": opt["nome"], "quantidade": 1}],
                                                }
                                            ],
                                        }
                                    ],
                                    "client_confirmed": True,
                                },
                            }
                        ],
                    ),
                    AIMessage(content="Pedido confirmado com sucesso! Segue seu link de rastreio."),
                ]
            )

            final_reply = await run_sales_agent(
                ctx_vaiper, chat_model=scripted_llm, settings=settings, include_order_creation=True
            )
            assert "Pedido confirmado" in final_reply

            vaiper_order = (
                await db.execute(
                    select(Pedido)
                    .where(Pedido.cliente_telefone == test_phone, Pedido.loja_codigo == "vaiper")
                    .order_by(Pedido.created_at.desc())
                    .limit(1)
                )
            ).scalar_one()
            created_order_ids.append(vaiper_order.id)
            assert vaiper_order.origem == "WHATSAPP_IA"
            assert vaiper_order.loja_codigo == "vaiper"
            expected_base = Decimal(str(target_prod.valor_promocional or target_prod.valor)) + Decimal(str(opt.get("adicional") or 0))
            assert vaiper_order.subtotal == expected_base.quantize(Decimal("0.01"))

            # 2. Venda completa STIG fora do horario (is_agendado=True + notificacao para equipe Stig)
            stig.open_days = []  # Simula loja fechada agora
            stig.open_time = time(11, 0)
            stig.close_time = time(23, 0)
            stig.handoff_phone = "5521988881111"
            stig.order_routing_mode = "SEPARATE_TAB_AND_WHATSAPP"
            await db.commit()

            sess_stig = WhatsAppSession(
                instance_id=stig.id,
                customer_phone=test_phone,
                customer_name="Cliente Stig IA",
                messages_history=[],
            )
            db.add(sess_stig)
            await db.flush()

            ctx_stig = AgentToolContext(
                db=db,
                instance=stig,
                session=sess_stig,
                customer_phone=test_phone,
                client=fake_evo,
                settings=settings,
            )
            tools_stig = {t.name: t for t in build_agent_tools(ctx_stig, include_order_creation=True)}
            res_raw = await tools_stig["create_confirmed_order"].ainvoke(
                {
                    "customer_name": "Cliente Stig IA",
                    "neighborhood": "Leblon",
                    "full_address": "Av Delfim Moreira, 50",
                    "payment_method": "PIX",
                    "items": [
                        {
                            "produto_id": str(target_prod.id),
                            "quantidade": 1,
                            "variacoes": [
                                {
                                    "grupo_nome": grp["titulo"],
                                    "opcoes": [{"id": opt["id"], "nome": opt["nome"], "quantidade": 1}],
                                }
                            ],
                        }
                    ],
                    "client_confirmed": True,
                }
            )
            res = json.loads(res_raw)
            assert res["created"] is True
            assert res["loja_codigo"] == "stig"
            assert res["is_agendado"] is True
            assert res["tracking_url"] is None
            assert res["team_notified"] is True
            created_order_ids.append(uuid.UUID(res["pedido_id"]))
            assert any(m["phone"] == "5521988881111" and "STIG IA" in m["text"] for m in fake_evo.sent_messages)

            # Restaura config original da Stig
            stig.open_days, stig.open_time, stig.close_time, stig.handoff_phone, stig.order_routing_mode = orig_stig
            await db.commit()
    finally:
        await _cleanup_orders_and_sessions(created_order_ids, [test_phone])


async def test_objections_web_specs_cache_and_anti_cancel_handoff():
    test_phone = "5521967129992"
    created_order_ids: list[uuid.UUID] = []
    fake_evo = FakeEvolutionClient()
    settings = get_settings()
    _MEMORY_SPEC_CACHE.clear()

    web_calls = 0

    async def fake_web_fetcher(name: str) -> str:
        nonlocal web_calls
        web_calls += 1
        if "inexistente" in name.lower():
            return ""
        return "Bateria 650mAh recarregavel USB-C com tela LED e 5% nicotina. Preco promocional R$ 19,90!"

    try:
        async with AsyncSessionLocal() as db:
            vaiper = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            orig_handoff_phone = vaiper.handoff_phone
            vaiper.handoff_phone = "5521977776666"
            await db.commit()

            sess = WhatsAppSession(
                instance_id=vaiper.id,
                customer_phone=test_phone,
                customer_name="Cliente Dificil",
                messages_history=[],
            )
            db.add(sess)
            await db.flush()

            ctx = AgentToolContext(
                db=db,
                instance=vaiper,
                session=sess,
                customer_phone=test_phone,
                client=fake_evo,
                settings=settings,
                web_fetcher=fake_web_fetcher,
            )
            tools = {t.name: t for t in build_agent_tools(ctx, include_order_creation=True)}

            # 1. Pesquisa web de especificacoes tecnicas remove preco e usa cache na 2a chamada
            unique_proto = f"Ignite V999 Proto {uuid.uuid4().hex[:6]}"
            spec1 = json.loads(await tools["search_product_specs_web"].ainvoke({"product_name": unique_proto}))
            assert spec1["found"] is True
            assert "USB-C" in spec1["technical_specs"]
            assert "R$ 19,90" not in spec1["technical_specs"]
            assert "[preco removido]" in spec1["technical_specs"]

            spec2 = json.loads(await tools["search_product_specs_web"].ainvoke({"product_name": unique_proto}))
            assert spec2["cached"] is True
            assert web_calls == 1

            # Busca sem fonte confiavel -> found=False com aviso anti-alucinacao
            spec_empty = json.loads(await tools["search_product_specs_web"].ainvoke({"product_name": "Pod Inexistente XYZ"}))
            assert spec_empty["found"] is False
            assert "NAO invente" in spec_empty["rule_notice"]

            # 2. Pedido abaixo do pedido_minimo bloqueado (produto simples sem variacao obrigatoria)
            cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
            min_val = float(cfg.pedido_minimo or 0) if cfg else 0.0
            cheap_candidates = (
                await db.execute(
                    select(Produto)
                    .where(Produto.ativo.is_(True), Produto.valor < Decimal("20.00"))
                    .order_by(Produto.valor.asc())
                )
            ).scalars().all()
            cheap_prod = next((p for p in cheap_candidates if not p.variacoes), None)
            if cheap_prod is not None and min_val > float(cheap_prod.valor):
                low_res = json.loads(
                    await tools["calculate_order_preview"].ainvoke(
                        {
                            "items": [{"produto_id": str(cheap_prod.id), "quantidade": 1}],
                            "neighborhood": "Leblon",
                        }
                    )
                )
                assert low_res["ok"] is False
                assert low_res["faltam_reais"] > 0

            # 3. Bairro inexistente nao inventa frete
            bad_bairro = json.loads(
                await tools["calculate_order_preview"].ainvoke(
                    {
                        "items": [{"produto_id": str(cheap_prod.id if cheap_prod else uuid.uuid4()), "quantidade": 1}],
                        "neighborhood": "Bairro Marte 999",
                    }
                )
            )
            assert bad_bairro["ok"] is False
            assert "nao encontrado" in bad_bairro["error"]

            # 4. Produto inativo / inexistente recusado
            bad_prod = json.loads(
                await tools["calculate_order_preview"].ainvoke(
                    {
                        "items": [{"produto_id": str(uuid.uuid4()), "quantidade": 1}],
                        "neighborhood": "Leblon",
                    }
                )
            )
            assert bad_prod["ok"] is False

            # 5. Bloqueio de cancelamento se pedido ja estiver PREPARANDO -> ativa handoff humano
            prep_order = Pedido(
                cliente_nome="Cliente Dificil",
                cliente_telefone=test_phone,
                bairro="Leblon",
                endereco_completo="Rua Teste, 10",
                metodo_pagamento="PIX",
                subtotal=Decimal("100.00"),
                taxa_entrega=Decimal("13.00"),
                desconto=Decimal("0.00"),
                total=Decimal("113.00"),
                is_agendado=False,
                status="PREPARANDO",
                origem="WHATSAPP_IA",
                loja_codigo="vaiper",
            )
            db.add(prep_order)
            await db.commit()
            await db.refresh(prep_order)
            created_order_ids.append(prep_order.id)

            cancel_res = json.loads(
                await tools["request_order_cancellation"].ainvoke(
                    {"order_code": str(prep_order.codigo_pedido), "reason": "Mudei de ideia"}
                )
            )
            assert cancel_res["cancelled"] is False
            assert cancel_res["blocked_by_status"] == "PREPARANDO"
            assert cancel_res["handoff_triggered"] is True
            await db.refresh(sess)
            assert sess.handoff_active is True
            assert any(m["phone"] == "5521977776666" for m in fake_evo.sent_messages)

            vaiper.handoff_phone = orig_handoff_phone
            await db.commit()
    finally:
        await _cleanup_orders_and_sessions(created_order_ids, [test_phone])


@pytest.mark.asyncio
async def test_neighborhood_guard_delivery_fee_and_no_premature_pix():
    """Garante que o robo NUNCA invente bairro (ex: Copacabana) nem exponha chave PIX antes da hora."""
    test_phone = "5521998810005"
    settings = get_settings()
    fake_evo = FakeEvolutionClient()

    try:
        async with AsyncSessionLocal() as db:
            vaiper = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            candidates = (
                await db.execute(
                    select(Produto)
                    .where(Produto.ativo.is_(True), Produto.valor >= Decimal("100.00"))
                    .order_by(Produto.ordem.asc())
                )
            ).scalars().all()
            prod = None
            grp_name = None
            opt = None
            for cand in candidates:
                for grp in cand.variacoes or []:
                    active_opts = [o for o in (grp.get("opcoes") or []) if o.get("ativo", True)]
                    if active_opts:
                        prod = cand
                        grp_name = grp.get("titulo")
                        opt = active_opts[0]
                        break
                if prod is not None:
                    break
            assert prod is not None

            sess = WhatsAppSession(
                instance_id=vaiper.id,
                customer_phone=test_phone,
                customer_name="Cliente Real",
                messages_history=[
                    {"role": "user", "text": "Strawbery ice", "timestamp": "2026-12-10T13:22:00-03:00"},
                    {"role": "user", "text": "1", "timestamp": "2026-12-10T13:22:10-03:00"},
                ],
            )
            db.add(sess)
            await db.flush()

            ctx = AgentToolContext(
                db=db,
                instance=vaiper,
                session=sess,
                customer_phone=test_phone,
                client=fake_evo,
                settings=settings,
            )
            tools = {t.name: t for t in build_agent_tools(ctx, include_order_creation=True)}

            # 1. Tentar chamar preview com Copacabana (nao dito pelo cliente) -> BLOQUEADO!
            blocked_prev = json.loads(
                await tools["calculate_order_preview"].ainvoke(
                    {
                        "items": [
                            {
                                "produto_id": str(prod.id),
                                "quantidade": 1,
                                "variacoes": (
                                    [{"grupo_nome": grp_name, "opcoes": [{"id": opt.get("id"), "nome": opt.get("nome"), "quantidade": 1}]}]
                                    if grp_name and opt
                                    else []
                                ),
                            }
                        ],
                        "neighborhood": "Copacabana",
                    }
                )
            )
            assert blocked_prev["ok"] is False
            assert blocked_prev["blocked_unmentioned_neighborhood"] is True

            # 2. Cliente pergunta o frete de Niteroi -> check_delivery_fee responde limpo
            sess.messages_history = list(sess.messages_history) + [
                {"role": "user", "text": "Qual frete pra Niteroi?", "timestamp": "2026-12-10T13:25:00-03:00"}
            ]
            fee_res = json.loads(await tools["check_delivery_fee"].ainvoke({"neighborhood": "Niterói"}))
            assert fee_res["found"] is True
            assert fee_res["taxa_entrega"] == 70.0

            # 3. Agora preview com Niteroi passa e NAO expoe chave_pix prematuramente
            ok_prev = json.loads(
                await tools["calculate_order_preview"].ainvoke(
                    {
                        "items": [
                            {
                                "produto_id": str(prod.id),
                                "quantidade": 1,
                                "variacoes": (
                                    [{"grupo_nome": grp_name, "opcoes": [{"id": opt.get("id"), "nome": opt.get("nome"), "quantidade": 1}]}]
                                    if grp_name and opt
                                    else []
                                ),
                            }
                        ],
                        "neighborhood": "Niterói",
                    }
                )
            )
            assert ok_prev["ok"] is True
            assert "chave_pix" not in ok_prev
    finally:
        await _cleanup_orders_and_sessions([], [test_phone])


@pytest.mark.asyncio
async def test_pix_receipt_anti_fraud_and_closed_hours_specs():
    """Valida triagem de comprovante PIX (agendado, valor errado, destinatario errado, valido) e specs de madrugada."""
    from src.modules.ai.receipt_analyzer import evaluate_pix_receipt_data
    from src.modules.ai.web_specs import fetch_product_specs_web

    # 1. Comprovante PIX AGENDADO -> rejeitado imediatamente
    sched = evaluate_pix_receipt_data(
        {
            "is_pix_receipt": True,
            "is_scheduled": True,
            "status_detected": "AGENDADO",
            "amount": 199.0,
            "recipient_name_or_key": "21984338537",
            "suspicion_flags": [],
            "image_description": "Comprovante de Pix agendado para amanha",
        },
        expected_amount=199.0,
        expected_pix_key="21984338537",
    )
    assert sched["verdict"] == "REJEITADO_AGENDADO"

    # 2. Valor divergente -> bloqueado
    wrong_amt = evaluate_pix_receipt_data(
        {
            "is_pix_receipt": True,
            "is_scheduled": False,
            "status_detected": "CONCLUIDO",
            "amount": 10.0,
            "recipient_name_or_key": "21984338537",
            "suspicion_flags": [],
            "image_description": "Comprovante Pix R$ 10,00",
        },
        expected_amount=199.0,
        expected_pix_key="21984338537",
    )
    assert wrong_amt["verdict"] == "VALOR_DIVERGENTE"

    # 3. Destinatario divergente -> bloqueado
    wrong_key = evaluate_pix_receipt_data(
        {
            "is_pix_receipt": True,
            "is_scheduled": False,
            "status_detected": "CONCLUIDO",
            "amount": 199.0,
            "recipient_name_or_key": "21911112222",
            "suspicion_flags": [],
            "image_description": "Comprovante Pix concluido",
        },
        expected_amount=199.0,
        expected_pix_key="21984338537",
    )
    assert wrong_key["verdict"] == "DESTINATARIO_DIVERGENTE"

    # 4. Comprovante valido -> recebido com alerta obrigatorio de conferir no extrato
    from datetime import datetime
    from zoneinfo import ZoneInfo

    today_br = datetime.now(ZoneInfo("America/Sao_Paulo")).strftime("%d/%m/%Y %H:%M")
    ok_pix = evaluate_pix_receipt_data(
        {
            "is_pix_receipt": True,
            "is_scheduled": False,
            "status_detected": "CONCLUIDO",
            "amount": 199.0,
            "recipient_name_or_key": "21984338537",
            "transaction_date": today_br,
            "suspicion_flags": [],
            "image_description": "Comprovante Pix concluido",
        },
        expected_amount=199.0,
        expected_pix_key="21984338537",
    )
    assert ok_pix["verdict"] == "RECEBIDO_CONFERIR_EXTRATO"
    assert "extrato" in ok_pix["summary_for_agent"].lower()

    # 5. Foto de produto (nao comprovante) -> NAO_E_COMPROVANTE
    not_pix = evaluate_pix_receipt_data(
        {
            "is_pix_receipt": False,
            "is_scheduled": False,
            "status_detected": "NAO_E_COMPROVANTE",
            "image_description": "Foto de um pod descartavel Ignite",
        }
    )
    assert not_pix["verdict"] == "NAO_E_COMPROVANTE"

    # 6. Busca web sem resultado com loja FECHADA -> nao oferece humano de madrugada nem PIX antecipado
    async def empty_fetcher(_name: str) -> str:
        return ""

    closed_spec = await fetch_product_specs_web(
        f"Modelo Desconhecido {uuid.uuid4().hex[:6]}",
        fetcher=empty_fetcher,
        store_open=False,
    )
    assert closed_spec["found"] is False
    assert "SEM pagamento antecipado" in closed_spec["rule_notice"]
    assert "NAO ofereca chamar atendente humano" in closed_spec["rule_notice"]


@pytest.mark.asyncio
async def test_session_concurrency_isolation_and_lock():
    """Garante locks isolados entre clientes diferentes e serializacao para o mesmo cliente."""
    from src.modules.ai.responder import _get_session_lock

    lock_a1 = _get_session_lock("vaiper-shop-rio", "5521999990001")
    lock_a2 = _get_session_lock("vaiper-shop-rio", "5521999990001")
    lock_b = _get_session_lock("vaiper-shop-rio", "5521999990002")
    lock_stig = _get_session_lock("stig-vape-rio", "5521999990001")

    assert lock_a1 is lock_a2
    assert lock_a1 is not lock_b
    assert lock_a1 is not lock_stig


@pytest.mark.asyncio
async def test_receipt_tuple_unpack_change_for_guard_and_product_lookup():
    """Regressao dos bugs reais: tupla download_media_base64, troco menor que total, lookup por tokens e sanitizacao."""
    from src.modules.ai.agent_graph import _sanitize_whatsapp_reply
    from src.modules.ai.receipt_analyzer import download_and_analyze_whatsapp_image
    from src.modules.ai.tools import _find_product_by_id_or_name

    # 1. download_media_base64 retorna tupla (b64, mimetype) -> nao pode dar AttributeError
    fake_evo = FakeEvolutionClient()

    async def fake_vision(_b64: str, mime: str, _prompt: str) -> dict[str, Any]:
        assert mime.startswith("image/")
        return {
            "is_pix_receipt": True,
            "is_scheduled": True,
            "status_detected": "AGENDADO",
            "amount": 370.0,
            "recipient_name_or_key": "21984338537",
            "suspicion_flags": [],
            "image_description": "Comprovante Pix agendado",
        }

    res = await download_and_analyze_whatsapp_image(
        "vaiper-shop-rio",
        {"key": {"id": "img_1"}, "message": {"imageMessage": {"mimetype": "image/jpeg"}}},
        expected_amount=370.0,
        expected_pix_key="21984338537",
        client=fake_evo,
        vision_caller=fake_vision,
    )
    assert res["verdict"] == "REJEITADO_AGENDADO"

    # 2. Lookup por tokens ("Ignite V155 Ice") acha o Ignite V155 real e nao diz fora de estoque
    test_phone = "5521998810006"
    try:
        async with AsyncSessionLocal() as db:
            found_v155 = await _find_product_by_id_or_name(db, "Ignite V155 Ice")
            assert found_v155 is not None
            assert "V155" in found_v155.nome.upper()

            # 2b. Fuzzy matching de bairro por erro de audio/digitacao ("Peixincha" -> "Pechincha")
            from src.modules.ai.tools import _find_frete
            frete_pechincha, _ = await _find_frete(db, "Peixincha")
            assert frete_pechincha is not None
            assert "pechincha" in frete_pechincha.bairro.lower()

            # 3. Troco menor que o total e bloqueado na preview
            vaiper = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            sess = WhatsAppSession(
                instance_id=vaiper.id,
                customer_phone=test_phone,
                customer_name="Teste Troco",
                messages_history=[{"role": "user", "text": "Entrega em Niteroi", "timestamp": "2026-12-10T14:15:00-03:00"}],
            )
            db.add(sess)
            await db.flush()
            ctx = AgentToolContext(db=db, instance=vaiper, session=sess, customer_phone=test_phone, client=fake_evo)
            tools = {t.name: t for t in build_agent_tools(ctx, include_order_creation=True)}

            grp = (found_v155.variacoes or [])[0]
            opt = next(o for o in grp["opcoes"] if o.get("ativo", True))
            bad_change = json.loads(
                await tools["calculate_order_preview"].ainvoke(
                    {
                        "items": [
                            {
                                "produto_id": str(found_v155.id),
                                "quantidade": 1,
                                "variacoes": [{"grupo_nome": grp["titulo"], "opcoes": [{"id": opt["id"], "nome": opt["nome"], "quantidade": 1}]}],
                            }
                        ],
                        "neighborhood": "Niterói",
                        "payment_method": "DINHEIRO",
                        "change_for": 200.0,
                    }
                )
            )
            assert bad_change["ok"] is False
            assert bad_change["invalid_change_for"] is True
    finally:
        await _cleanup_orders_and_sessions([], [test_phone])

    # 4. Sanitizacao remove [No further response], **negrito**, espaco colado e loops de repeticao
    assert _sanitize_whatsapp_reply("Resumo **Total:** R$ 370?E agora[No further response]") == "Resumo *Total:* R$ 370? E agora"
    assert (
        _sanitize_whatsapp_reply(
            "Qual bairro de entrega, por favor? Qual o bairro de entrega? Qual o bairro de entrega? Qual o bairro de entrega?"
        )
        == "Qual bairro de entrega, por favor?"
    )
