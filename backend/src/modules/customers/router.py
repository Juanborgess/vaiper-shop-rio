from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.models import AdminUser, ClienteView
from src.modules.auth.security import get_current_admin
from src.schemas.api import ClienteOut

router = APIRouter(tags=["Customers"])


@router.get("/api/admin/customers", response_model=list[ClienteOut])
async def list_admin_customers(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[ClienteOut]:
    rows = (
        await db.execute(select(ClienteView).order_by(ClienteView.ultimo_pedido.desc()))
    ).scalars().all()
    return [ClienteOut.model_validate(row) for row in rows]
