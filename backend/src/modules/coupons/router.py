from decimal import Decimal
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.models import AdminUser, Cupom
from src.modules.auth.security import get_current_admin
from src.modules.orders.pricing import validate_coupon_entity
from src.schemas.api import CupomIn, CupomOut, CupomValidateOut

router = APIRouter(tags=["Coupons"])


@router.get("/api/coupons/validate", response_model=CupomValidateOut)
async def validate_coupon(
    code: str = Query(..., min_length=1),
    subtotal: Decimal | None = Query(default=None, ge=0),
    phone: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> CupomValidateOut:
    cupom = await validate_coupon_entity(db, code, subtotal=subtotal, phone=phone)
    return CupomValidateOut(
        codigo=cupom.codigo,
        porcentagem_desconto=int(cupom.porcentagem_desconto or 0),
        tipo_desconto=cupom.tipo_desconto or "PERCENTUAL",
        valor_desconto=float(cupom.valor_desconto or 0),
        valor_minimo_pedido=float(cupom.valor_minimo_pedido or 0),
        somente_primeira_compra=bool(cupom.somente_primeira_compra),
    )


@router.get("/api/admin/coupons", response_model=list[CupomOut])
async def list_admin_coupons(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[CupomOut]:
    rows = (await db.execute(select(Cupom).order_by(Cupom.codigo.asc()))).scalars().all()
    return [CupomOut.model_validate(row) for row in rows]


@router.post("/api/admin/coupons", response_model=CupomOut, status_code=status.HTTP_201_CREATED)
async def create_admin_coupon(
    payload: CupomIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> CupomOut:
    data = payload.model_dump()
    data["codigo"] = data["codigo"].strip().upper()
    cupom = Cupom(**data)
    db.add(cupom)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Codigo de cupom ja existe.") from exc
    await db.refresh(cupom)
    return CupomOut.model_validate(cupom)


@router.put("/api/admin/coupons/{coupon_id}", response_model=CupomOut)
async def update_admin_coupon(
    coupon_id: uuid.UUID,
    payload: CupomIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> CupomOut:
    cupom = (await db.execute(select(Cupom).where(Cupom.id == coupon_id))).scalar_one_or_none()
    if cupom is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cupom nao encontrado.")
    data = payload.model_dump()
    data["codigo"] = data["codigo"].strip().upper()
    for field, value in data.items():
        setattr(cupom, field, value)
    await db.commit()
    await db.refresh(cupom)
    return CupomOut.model_validate(cupom)


@router.delete("/api/admin/coupons/{coupon_id}")
async def delete_admin_coupon(
    coupon_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    cupom = (await db.execute(select(Cupom).where(Cupom.id == coupon_id))).scalar_one_or_none()
    if cupom is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cupom nao encontrado.")
    await db.delete(cupom)
    await db.commit()
    return {"success": True}
