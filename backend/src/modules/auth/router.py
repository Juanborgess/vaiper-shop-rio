from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.config.settings import get_settings
from src.middlewares.rate_limit import limiter
from src.models import AdminUser
from src.modules.auth.security import COOKIE_NAME, create_access_token, get_current_admin, verify_password
from src.schemas.api import AdminUserOut, LoginRequest, LoginResponse

router = APIRouter(prefix="/api/auth", tags=["Auth"])


@router.post("/login", response_model=LoginResponse)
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


@router.post("/logout")
async def logout(response: Response) -> dict[str, bool]:
    response.delete_cookie(key=COOKIE_NAME, path="/")
    return {"success": True}


@router.get("/me", response_model=AdminUserOut)
async def get_me(current_admin: AdminUser = Depends(get_current_admin)) -> AdminUserOut:
    return AdminUserOut.model_validate(current_admin)
