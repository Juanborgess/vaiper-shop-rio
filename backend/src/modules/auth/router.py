import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.config.settings import get_settings
from src.middlewares.rate_limit import limiter
from src.models import AdminUser
from src.modules.auth.security import (
    COOKIE_NAME,
    create_access_token,
    get_current_admin,
    hash_password,
    verify_password,
)
from src.schemas.api import AdminUserCreate, AdminUserOut, AdminUserUpdate, LoginRequest, LoginResponse

router = APIRouter(tags=["Auth"])


@router.post("/api/auth/login", response_model=LoginResponse)
@limiter.limit("5/minute")
async def login(
    request: Request,
    payload: LoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> LoginResponse:
    email_norm = payload.email.strip().lower()
    user = (
        await db.execute(select(AdminUser).where(AdminUser.email == email_norm, AdminUser.is_active.is_(True)))
    ).scalar_one_or_none()

    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha invalidos.",
        )

    token = create_access_token(user.id, user.email)
    settings = get_settings()
    is_prod = settings.APP_ENV == "production"
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=is_prod,
        max_age=settings.JWT_EXPIRE_MINUTES * 60,
        path="/",
    )

    return LoginResponse(
        access_token=token,
        user=AdminUserOut.model_validate(user),
    )


@router.post("/api/auth/logout")
async def logout(response: Response) -> dict[str, bool]:
    response.delete_cookie(key=COOKIE_NAME, path="/")
    return {"success": True}


@router.get("/api/auth/me", response_model=AdminUserOut)
async def get_me(current_admin: AdminUser = Depends(get_current_admin)) -> AdminUserOut:
    return AdminUserOut.model_validate(current_admin)


@router.get("/api/admin/users", response_model=list[AdminUserOut])
async def list_admin_users(
    db: AsyncSession = Depends(get_db),
    _current_admin: AdminUser = Depends(get_current_admin),
) -> list[AdminUserOut]:
    rows = (await db.execute(select(AdminUser).order_by(AdminUser.created_at.asc()))).scalars().all()
    return [AdminUserOut.model_validate(u) for u in rows]


@router.post("/api/admin/users", response_model=AdminUserOut, status_code=status.HTTP_201_CREATED)
async def create_admin_user(
    payload: AdminUserCreate,
    db: AsyncSession = Depends(get_db),
    _current_admin: AdminUser = Depends(get_current_admin),
) -> AdminUserOut:
    email_norm = payload.email.strip().lower()
    if "@" not in email_norm or "." not in email_norm.split("@")[-1]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Informe um e-mail valido.")

    existing = (await db.execute(select(AdminUser).where(AdminUser.email == email_norm))).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Ja existe um acesso com esse e-mail.")

    user = AdminUser(
        name=payload.name.strip(),
        email=email_norm,
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return AdminUserOut.model_validate(user)


@router.patch("/api/admin/users/{user_id}", response_model=AdminUserOut)
async def update_admin_user(
    user_id: uuid.UUID,
    payload: AdminUserUpdate,
    db: AsyncSession = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
) -> AdminUserOut:
    target = (await db.execute(select(AdminUser).where(AdminUser.id == user_id))).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario nao encontrado.")

    if payload.is_active is False and target.id == current_admin.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Voce nao pode desativar seu proprio usuario.")

    if payload.is_active is False and target.is_active:
        active_count = await db.scalar(select(func.count()).select_from(AdminUser).where(AdminUser.is_active.is_(True)))
        if (active_count or 0) <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Mantenha pelo menos um usuario administrador ativo.",
            )

    if payload.name is not None:
        target.name = payload.name.strip()
    if payload.role is not None:
        target.role = payload.role
    if payload.is_active is not None:
        target.is_active = payload.is_active
    if payload.password:
        target.password_hash = hash_password(payload.password)

    await db.commit()
    await db.refresh(target)
    return AdminUserOut.model_validate(target)


@router.delete("/api/admin/users/{user_id}")
async def delete_admin_user(
    user_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    target = (await db.execute(select(AdminUser).where(AdminUser.id == user_id))).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario nao encontrado.")
    if target.id == current_admin.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Voce nao pode remover seu proprio usuario.")

    active_count = await db.scalar(select(func.count()).select_from(AdminUser).where(AdminUser.is_active.is_(True)))
    if target.is_active and (active_count or 0) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mantenha pelo menos um usuario administrador ativo.",
        )

    await db.delete(target)
    await db.commit()
    return {"success": True}
