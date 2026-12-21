import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.models import AdminUser, Produto, Promocao
from src.modules.auth.security import get_current_admin
from src.schemas.api import ProdutoOut, PromocaoIn, PromocaoOut

router = APIRouter(tags=["Promos"])


@router.get("/api/promos", response_model=list[PromocaoOut])
async def list_public_promos(
    secao: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[PromocaoOut]:
    stmt = select(Promocao).where(Promocao.ativo.is_(True))
    if secao:
        stmt = stmt.where(Promocao.secao == secao)
    rows = (await db.execute(stmt.order_by(Promocao.ordem.asc(), Promocao.created_at.desc()))).scalars().all()
    return [PromocaoOut.model_validate(row) for row in rows]


@router.get("/api/promos/highlight")
async def get_public_highlight_promo(db: AsyncSession = Depends(get_db)) -> dict:
    """Retorna a promocao destaque ativa com card_product e produtos vinculados."""
    promo = (
        await db.execute(
            select(Promocao)
            .where(Promocao.ativo.is_(True), Promocao.secao == "highlight")
            .order_by(Promocao.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if promo is None:
        return {"promo": None, "card_product": None, "linked_products": []}

    card_product = None
    if promo.card_tipo == "product" and promo.card_produto_id:
        prod = (await db.execute(select(Produto).where(Produto.id == promo.card_produto_id))).scalar_one_or_none()
        if prod is not None:
            card_product = ProdutoOut.model_validate(prod)

    linked_products: list[ProdutoOut] = []
    if promo.produtos_ids:
        linked_uuids: list[uuid.UUID] = []
        for raw_id in promo.produtos_ids:
            try:
                linked_uuids.append(uuid.UUID(str(raw_id)))
            except ValueError:
                continue
        if linked_uuids:
            rows = (await db.execute(select(Produto).where(Produto.id.in_(linked_uuids)))).scalars().all()
            by_id = {row.id: row for row in rows}
            for uid in linked_uuids:
                if uid in by_id:
                    linked_products.append(ProdutoOut.model_validate(by_id[uid]))

    return {
        "promo": PromocaoOut.model_validate(promo),
        "card_product": card_product,
        "linked_products": linked_products,
    }


@router.get("/api/admin/promos", response_model=list[PromocaoOut])
async def list_admin_promos(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[PromocaoOut]:
    rows = (await db.execute(select(Promocao).order_by(Promocao.secao.asc(), Promocao.ordem.asc(), Promocao.created_at.desc()))).scalars().all()
    return [PromocaoOut.model_validate(row) for row in rows]


@router.post("/api/admin/promos", response_model=PromocaoOut, status_code=status.HTTP_201_CREATED)
async def create_admin_promo(
    payload: PromocaoIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> PromocaoOut:
    promo = Promocao(**payload.model_dump())
    db.add(promo)
    await db.commit()
    await db.refresh(promo)
    return PromocaoOut.model_validate(promo)


@router.put("/api/admin/promos/{promo_id}", response_model=PromocaoOut)
async def update_admin_promo(
    promo_id: uuid.UUID,
    payload: PromocaoIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> PromocaoOut:
    promo = (await db.execute(select(Promocao).where(Promocao.id == promo_id))).scalar_one_or_none()
    if promo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Promocao nao encontrada.")
    for field, value in payload.model_dump().items():
        setattr(promo, field, value)
    await db.commit()
    await db.refresh(promo)
    return PromocaoOut.model_validate(promo)


@router.delete("/api/admin/promos/{promo_id}")
async def delete_admin_promo(
    promo_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    promo = (await db.execute(select(Promocao).where(Promocao.id == promo_id))).scalar_one_or_none()
    if promo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Promocao nao encontrada.")
    await db.delete(promo)
    await db.commit()
    return {"success": True}
