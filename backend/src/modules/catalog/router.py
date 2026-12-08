import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.models import AdminUser, Categoria, Produto
from src.modules.auth.security import get_current_admin
from src.schemas.api import (
    CategoriaBase,
    CategoriaOut,
    ProdutoIn,
    ProdutoOut,
    ProdutoUpdate,
    ReorderItem,
)

router = APIRouter(tags=["Catalog"])


@router.get("/api/products", response_model=list[ProdutoOut])
async def list_public_products(db: AsyncSession = Depends(get_db)) -> list[ProdutoOut]:
    rows = (
        await db.execute(
            select(Produto)
            .where(Produto.ativo.is_(True))
            .order_by(Produto.ordem.asc(), Produto.created_at.desc())
        )
    ).scalars().all()
    return [ProdutoOut.model_validate(row) for row in rows]


@router.get("/api/products/{product_id}", response_model=ProdutoOut)
async def get_public_product(product_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> ProdutoOut:
    row = (
        await db.execute(select(Produto).where(Produto.id == product_id, Produto.ativo.is_(True)))
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produto nao encontrado.")
    return ProdutoOut.model_validate(row)


@router.get("/api/categories", response_model=list[CategoriaOut])
async def list_public_categories(db: AsyncSession = Depends(get_db)) -> list[CategoriaOut]:
    rows = (await db.execute(select(Categoria).order_by(Categoria.ordem.asc()))).scalars().all()
    return [CategoriaOut.model_validate(row) for row in rows]


@router.get("/api/admin/products", response_model=list[ProdutoOut])
async def list_admin_products(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[ProdutoOut]:
    rows = (
        await db.execute(select(Produto).order_by(Produto.ordem.asc(), Produto.created_at.desc()))
    ).scalars().all()
    return [ProdutoOut.model_validate(row) for row in rows]


@router.post("/api/admin/products", response_model=ProdutoOut, status_code=status.HTTP_201_CREATED)
async def create_admin_product(
    payload: ProdutoIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> ProdutoOut:
    data = payload.model_dump()
    if not data.get("categoria_id"):
        cat = (await db.execute(select(Categoria).where(Categoria.nome == data["categoria"]))).scalar_one_or_none()
        if cat:
            data["categoria_id"] = cat.id

    product = Produto(**data)
    db.add(product)
    await db.commit()
    await db.refresh(product)
    return ProdutoOut.model_validate(product)


@router.put("/api/admin/products/{product_id}", response_model=ProdutoOut)
async def update_admin_product(
    product_id: uuid.UUID,
    payload: ProdutoUpdate,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> ProdutoOut:
    product = (await db.execute(select(Produto).where(Produto.id == product_id))).scalar_one_or_none()
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produto nao encontrado.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(product, field, value)

    await db.commit()
    await db.refresh(product)
    return ProdutoOut.model_validate(product)


@router.patch("/api/admin/products/reorder")
async def reorder_admin_products(
    items: list[ReorderItem],
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    for item in items:
        values: dict = {"ordem": item.ordem}
        if item.categoria is not None:
            values["categoria"] = item.categoria
        if item.categoria_id is not None:
            values["categoria_id"] = item.categoria_id
        await db.execute(update(Produto).where(Produto.id == item.id).values(**values))
    await db.commit()
    return {"success": True}


@router.delete("/api/admin/products/{product_id}")
async def delete_admin_product(
    product_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict:
    product = (await db.execute(select(Produto).where(Produto.id == product_id))).scalar_one_or_none()
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produto nao encontrado.")

    try:
        await db.delete(product)
        await db.commit()
        return {"deleted": True, "soft_deleted": False}
    except IntegrityError:
        await db.rollback()
        product = (await db.execute(select(Produto).where(Produto.id == product_id))).scalar_one()
        product.ativo = False
        await db.commit()
        await db.refresh(product)
        return {"deleted": False, "soft_deleted": True, "product": ProdutoOut.model_validate(product)}


@router.get("/api/admin/categories", response_model=list[CategoriaOut])
async def list_admin_categories(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[CategoriaOut]:
    rows = (await db.execute(select(Categoria).order_by(Categoria.ordem.asc()))).scalars().all()
    counts_rows = (
        await db.execute(
            select(Produto.categoria_id, Produto.categoria, func.count(Produto.id))
            .group_by(Produto.categoria_id, Produto.categoria)
        )
    ).all()

    by_id: dict[uuid.UUID, int] = {}
    by_name: dict[str, int] = {}
    for cat_id, cat_name, cnt in counts_rows:
        if cat_id:
            by_id[cat_id] = by_id.get(cat_id, 0) + int(cnt)
        elif cat_name:
            by_name[cat_name] = by_name.get(cat_name, 0) + int(cnt)

    result: list[CategoriaOut] = []
    for cat in rows:
        out = CategoriaOut.model_validate(cat)
        out.produtos_count = by_id.get(cat.id, 0) + by_name.get(cat.nome, 0)
        result.append(out)
    return result


@router.post("/api/admin/categories", response_model=CategoriaOut, status_code=status.HTTP_201_CREATED)
async def create_admin_category(
    payload: CategoriaBase,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> CategoriaOut:
    existing = (
        await db.execute(select(Categoria).where(func.lower(Categoria.nome) == payload.nome.strip().lower()))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Ja existe uma categoria com este nome.")

    cat = Categoria(nome=payload.nome.strip(), ordem=payload.ordem)
    db.add(cat)
    await db.commit()
    await db.refresh(cat)
    return CategoriaOut.model_validate(cat)


@router.put("/api/admin/categories/{category_id}", response_model=CategoriaOut)
async def update_admin_category(
    category_id: uuid.UUID,
    payload: CategoriaBase,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> CategoriaOut:
    cat = (await db.execute(select(Categoria).where(Categoria.id == category_id))).scalar_one_or_none()
    if cat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoria nao encontrada.")

    new_name = payload.nome.strip()
    dup = (
        await db.execute(
            select(Categoria).where(func.lower(Categoria.nome) == new_name.lower(), Categoria.id != category_id)
        )
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Ja existe uma categoria com este nome.")

    old_name = cat.nome
    cat.nome = new_name
    await db.execute(
        update(Produto)
        .where((Produto.categoria_id == category_id) | (Produto.categoria == old_name))
        .values(categoria=new_name, categoria_id=category_id)
    )
    await db.commit()
    await db.refresh(cat)
    return CategoriaOut.model_validate(cat)


@router.patch("/api/admin/categories/reorder")
async def reorder_admin_categories(
    items: list[ReorderItem],
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    for item in items:
        await db.execute(update(Categoria).where(Categoria.id == item.id).values(ordem=item.ordem))
    await db.commit()
    return {"success": True}


@router.delete("/api/admin/categories/{category_id}")
async def delete_admin_category(
    category_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    cat = (await db.execute(select(Categoria).where(Categoria.id == category_id))).scalar_one_or_none()
    if cat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoria nao encontrada.")

    linked_count = await db.scalar(
        select(func.count())
        .select_from(Produto)
        .where((Produto.categoria_id == category_id) | (Produto.categoria == cat.nome))
    )
    if linked_count and linked_count > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Existem produtos vinculados a esta categoria. Mova-os primeiro.",
        )

    await db.delete(cat)
    await db.commit()
    return {"success": True}
