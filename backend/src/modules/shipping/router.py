import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.models import AdminUser, TaxaFrete
from src.modules.auth.security import get_current_admin
from src.schemas.api import TaxaFreteIn, TaxaFreteOut

router = APIRouter(tags=["Shipping"])


@router.get("/api/fretes", response_model=list[TaxaFreteOut])
async def list_public_fretes(db: AsyncSession = Depends(get_db)) -> list[TaxaFreteOut]:
    rows = (await db.execute(select(TaxaFrete).order_by(TaxaFrete.bairro.asc()))).scalars().all()
    return [TaxaFreteOut.model_validate(row) for row in rows]


@router.post("/api/admin/fretes", response_model=TaxaFreteOut, status_code=status.HTTP_201_CREATED)
async def create_admin_frete(
    payload: TaxaFreteIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> TaxaFreteOut:
    row = TaxaFrete(bairro=payload.bairro.strip(), valor=payload.valor, unidade_google=payload.unidade_google)
    db.add(row)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Bairro ja cadastrado.") from exc
    await db.refresh(row)
    return TaxaFreteOut.model_validate(row)


@router.put("/api/admin/fretes/{frete_id}", response_model=TaxaFreteOut)
async def update_admin_frete(
    frete_id: uuid.UUID,
    payload: TaxaFreteIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> TaxaFreteOut:
    row = (await db.execute(select(TaxaFrete).where(TaxaFrete.id == frete_id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Taxa de frete nao encontrada.")
    row.bairro = payload.bairro.strip()
    row.valor = payload.valor
    row.unidade_google = payload.unidade_google
    await db.commit()
    await db.refresh(row)
    return TaxaFreteOut.model_validate(row)


@router.delete("/api/admin/fretes/{frete_id}")
async def delete_admin_frete(
    frete_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    row = (await db.execute(select(TaxaFrete).where(TaxaFrete.id == frete_id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Taxa de frete nao encontrada.")
    await db.delete(row)
    await db.commit()
    return {"success": True}
