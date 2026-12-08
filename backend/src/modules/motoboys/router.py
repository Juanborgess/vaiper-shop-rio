import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.models import AdminUser, Motoboy, Pedido
from src.modules.auth.security import get_current_admin
from src.schemas.api import MotoboyIn, MotoboyOut

router = APIRouter(tags=["Motoboys"])


@router.get("/api/admin/motoboys", response_model=list[MotoboyOut])
async def list_admin_motoboys(
    only_active: bool = False,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[MotoboyOut]:
    stmt = select(Motoboy).order_by(Motoboy.nome.asc())
    if only_active:
        stmt = stmt.where(Motoboy.ativo.is_(True))
    rows = (await db.execute(stmt)).scalars().all()
    return [MotoboyOut.model_validate(row) for row in rows]


@router.post("/api/admin/motoboys", response_model=MotoboyOut, status_code=status.HTTP_201_CREATED)
async def create_admin_motoboy(
    payload: MotoboyIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> MotoboyOut:
    mb = Motoboy(**payload.model_dump())
    db.add(mb)
    await db.commit()
    await db.refresh(mb)
    return MotoboyOut.model_validate(mb)


@router.put("/api/admin/motoboys/{motoboy_id}", response_model=MotoboyOut)
async def update_admin_motoboy(
    motoboy_id: uuid.UUID,
    payload: MotoboyIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> MotoboyOut:
    mb = (await db.execute(select(Motoboy).where(Motoboy.id == motoboy_id))).scalar_one_or_none()
    if mb is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Motoboy nao encontrado.")
    for field, value in payload.model_dump().items():
        setattr(mb, field, value)
    await db.commit()
    await db.refresh(mb)
    return MotoboyOut.model_validate(mb)


@router.delete("/api/admin/motoboys/{motoboy_id}")
async def delete_admin_motoboy(
    motoboy_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    mb = (await db.execute(select(Motoboy).where(Motoboy.id == motoboy_id))).scalar_one_or_none()
    if mb is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Motoboy nao encontrado.")

    linked_orders = await db.scalar(
        select(func.count()).select_from(Pedido).where(Pedido.motoboy_id == motoboy_id)
    )
    if linked_orders and linked_orders > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Motoboy possui historico de pedidos vinculados. Apenas desative-o.",
        )

    await db.delete(mb)
    await db.commit()
    return {"success": True}
