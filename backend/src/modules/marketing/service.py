from datetime import datetime, timedelta, timezone
from decimal import Decimal
import uuid
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from src.models import (
    CarrinhoAbandonado,
    CashbackCarteira,
    CashbackMovimentacao,
    ConfiguracaoLoja,
    Pedido,
    Produto,
    TemplateCrmMarketing,
)
from src.modules.orders.pricing import normalize_customer_phone, quantize_money


async def consume_cashback_on_order_created(
    db: AsyncSession,
    pedido: Pedido,
) -> None:
    if not pedido.cashback_usado or Decimal(pedido.cashback_usado) <= 0:
        return
    norm_phone = normalize_customer_phone(pedido.cliente_telefone)
    if not norm_phone:
        return

    wallet = (
        await db.execute(
            select(CashbackCarteira).where(CashbackCarteira.telefone == norm_phone).with_for_update()
        )
    ).scalar_one_or_none()
    if wallet is None:
        return

    used = quantize_money(min(Decimal(wallet.saldo_atual), Decimal(pedido.cashback_usado)))
    wallet.saldo_atual = quantize_money(max(Decimal("0.00"), Decimal(wallet.saldo_atual) - used))
    wallet.updated_at = datetime.now(timezone.utc)
    db.add(
        CashbackMovimentacao(
            telefone=norm_phone,
            pedido_id=pedido.id,
            tipo="DEBITO",
            valor=used,
            descricao=f"Resgate no pedido #{pedido.codigo_pedido}",
        )
    )


async def mark_abandoned_carts_converted(db: AsyncSession, phone: str) -> None:
    norm_phone = normalize_customer_phone(phone)
    if not norm_phone:
        return
    rows = (
        await db.execute(
            select(CarrinhoAbandonado).where(
                CarrinhoAbandonado.telefone == norm_phone,
                CarrinhoAbandonado.status.in_(["PENDENTE", "CHAMADO"]),
            )
        )
    ).scalars().all()
    now_utc = datetime.now(timezone.utc)
    for row in rows:
        row.status = "CONVERTIDO"
        row.updated_at = now_utc


async def process_cashback_on_status_change(
    db: AsyncSession,
    pedido: Pedido,
    prev_status: str | None,
    new_status: str,
) -> None:
    """Credita cashback apenas quando pedido vira ENTREGUE; estorna se CANCELADO."""
    norm_phone = normalize_customer_phone(pedido.cliente_telefone)
    if not norm_phone or prev_status == new_status:
        return

    now_utc = datetime.now(timezone.utc)

    # 1) Credita ao concluir entrega (idempotente por pedido_id + CREDITO)
    if new_status == "ENTREGUE" and Decimal(pedido.cashback_gerado or 0) > 0:
        already_credited = (
            await db.execute(
                select(CashbackMovimentacao.id).where(
                    CashbackMovimentacao.pedido_id == pedido.id,
                    CashbackMovimentacao.tipo == "CREDITO",
                )
            )
        ).scalar_one_or_none()
        if already_credited is None:
            cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
            valid_days = int(cfg.cashback_validade_dias or 20) if cfg else 20
            wallet = (
                await db.execute(
                    select(CashbackCarteira).where(CashbackCarteira.telefone == norm_phone).with_for_update()
                )
            ).scalar_one_or_none()
            if wallet is None:
                wallet = CashbackCarteira(
                    telefone=norm_phone,
                    cliente_nome=pedido.cliente_nome,
                    saldo_atual=Decimal("0.00"),
                )
                db.add(wallet)
            elif wallet.expira_em and (
                wallet.expira_em if wallet.expira_em.tzinfo else wallet.expira_em.replace(tzinfo=timezone.utc)
            ) < now_utc:
                wallet.saldo_atual = Decimal("0.00")

            credit_val = quantize_money(Decimal(pedido.cashback_gerado))
            wallet.cliente_nome = pedido.cliente_nome
            wallet.saldo_atual = quantize_money(Decimal(wallet.saldo_atual or 0) + credit_val)
            wallet.expira_em = now_utc + timedelta(days=valid_days)
            wallet.updated_at = now_utc
            db.add(
                CashbackMovimentacao(
                    telefone=norm_phone,
                    pedido_id=pedido.id,
                    tipo="CREDITO",
                    valor=credit_val,
                    descricao=f"Cashback do pedido #{pedido.codigo_pedido} entregue",
                )
            )

    # 2) Estornos ao cancelar
    if new_status == "CANCELADO":
        # Reembolsa saldo que o cliente gastou no pedido cancelado
        if Decimal(pedido.cashback_usado or 0) > 0:
            already_refunded = (
                await db.execute(
                    select(CashbackMovimentacao.id).where(
                        CashbackMovimentacao.pedido_id == pedido.id,
                        CashbackMovimentacao.tipo == "ESTORNO",
                    )
                )
            ).scalar_one_or_none()
            if already_refunded is None:
                wallet = (
                    await db.execute(
                        select(CashbackCarteira).where(CashbackCarteira.telefone == norm_phone).with_for_update()
                    )
                ).scalar_one_or_none()
                if wallet is None:
                    wallet = CashbackCarteira(
                        telefone=norm_phone,
                        cliente_nome=pedido.cliente_nome,
                        saldo_atual=Decimal("0.00"),
                    )
                    db.add(wallet)
                refund_val = quantize_money(Decimal(pedido.cashback_usado))
                wallet.saldo_atual = quantize_money(Decimal(wallet.saldo_atual or 0) + refund_val)
                wallet.updated_at = now_utc
                db.add(
                    CashbackMovimentacao(
                        telefone=norm_phone,
                        pedido_id=pedido.id,
                        tipo="ESTORNO",
                        valor=refund_val,
                        descricao=f"Estorno de resgate (pedido #{pedido.codigo_pedido} cancelado)",
                    )
                )

        # Se tinha gerado credito em entrega anterior e foi cancelado depois, revoga
        credited_row = (
            await db.execute(
                select(CashbackMovimentacao).where(
                    CashbackMovimentacao.pedido_id == pedido.id,
                    CashbackMovimentacao.tipo == "CREDITO",
                )
            )
        ).scalar_one_or_none()
        revoked_row = (
            await db.execute(
                select(CashbackMovimentacao.id).where(
                    CashbackMovimentacao.pedido_id == pedido.id,
                    CashbackMovimentacao.tipo == "EXPIRACAO",
                )
            )
        ).scalar_one_or_none()
        if credited_row is not None and revoked_row is None:
            wallet = (
                await db.execute(
                    select(CashbackCarteira).where(CashbackCarteira.telefone == norm_phone).with_for_update()
                )
            ).scalar_one_or_none()
            if wallet is not None:
                wallet.saldo_atual = quantize_money(
                    max(Decimal("0.00"), Decimal(wallet.saldo_atual or 0) - Decimal(credited_row.valor))
                )
                wallet.updated_at = now_utc
            db.add(
                CashbackMovimentacao(
                    telefone=norm_phone,
                    pedido_id=pedido.id,
                    tipo="EXPIRACAO",
                    valor=credited_row.valor,
                    descricao=f"Estorno de cashback gerado (pedido #{pedido.codigo_pedido} cancelado)",
                )
            )


async def get_active_cashback_balance(db: AsyncSession, raw_phone: str) -> dict:
    norm = normalize_customer_phone(raw_phone)
    if not norm:
        return {"telefone": "", "saldo_disponivel": 0.0, "expira_em": None}
    wallet = (
        await db.execute(select(CashbackCarteira).where(CashbackCarteira.telefone == norm))
    ).scalar_one_or_none()
    if wallet is None or Decimal(wallet.saldo_atual or 0) <= 0:
        return {"telefone": norm, "saldo_disponivel": 0.0, "expira_em": None}
    now_utc = datetime.now(timezone.utc)
    if wallet.expira_em is not None:
        exp = wallet.expira_em if wallet.expira_em.tzinfo else wallet.expira_em.replace(tzinfo=timezone.utc)
        if exp < now_utc:
            return {"telefone": norm, "saldo_disponivel": 0.0, "expira_em": wallet.expira_em.isoformat()}
    return {
        "telefone": norm,
        "saldo_disponivel": float(wallet.saldo_atual),
        "expira_em": wallet.expira_em.isoformat() if wallet.expira_em else None,
    }


def make_combo_description(items: list[tuple[Produto, int]]) -> str:
    parts = [f"{qty}x {prod.nome}" for prod, qty in items]
    return "Combo promocional com: " + " + ".join(parts)


async def ensure_default_crm_templates(db: AsyncSession) -> list[dict]:
    from src.models import TemplateCrmMarketing

    existing = (await db.execute(select(TemplateCrmMarketing).order_by(TemplateCrmMarketing.created_at.asc()))).scalars().all()
    if existing:
        return [
            {
                "id": str(t.id),
                "titulo": t.titulo,
                "segmento": t.segmento,
                "mensagem_template": t.mensagem_template,
                "cupom_codigo": t.cupom_codigo,
                "ativo": t.ativo,
            }
            for t in existing
        ]

    defaults = [
        TemplateCrmMarketing(
            id=uuid.uuid4(),
            titulo="Recuperação de Carrinho Gentil",
            segmento="abandonados",
            mensagem_template=(
                "Opa {nome}, tudo bem? Vi que você deixou {itens} no seu carrinho na Vaiper Shop Rio "
                "mas não chegou a finalizar. Ficou alguma dúvida sobre sabor ou entrega? Segue o link para concluir rapidinho: {link}"
            ),
        ),
        TemplateCrmMarketing(
            id=uuid.uuid4(),
            titulo="Reativação de Cliente Sumido (30d+)",
            segmento="inativos_30d",
            mensagem_template=(
                "Fala {nome}, tudo certo? Faz um tempinho que você não passa na Vaiper Shop Rio! "
                "Chegaram vários sabores novos no catálogo. Dá uma olhada aqui: {link}"
            ),
        ),
        TemplateCrmMarketing(
            id=uuid.uuid4(),
            titulo="Convite VIP / Reposição",
            segmento="vips",
            mensagem_template=(
                "Salve {nome}! Passando para avisar em primeira mão que temos destaque promocional hoje na Vaiper Shop Rio: {link}"
            ),
        ),
    ]
    for tpl in defaults:
        db.add(tpl)
    await db.commit()
    return [
        {
            "id": str(t.id),
            "titulo": t.titulo,
            "segmento": t.segmento,
            "mensagem_template": t.mensagem_template,
            "cupom_codigo": t.cupom_codigo,
            "ativo": t.ativo,
        }
        for t in defaults
    ]
