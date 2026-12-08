from pathlib import Path
import io
import time
import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, status
from PIL import Image, UnidentifiedImageError
from src.config.settings import get_settings
from src.models import AdminUser
from src.modules.auth.security import get_current_admin
from src.schemas.common import MediaUploadResponse

router = APIRouter(prefix="/api/media", tags=["Media"])

ALLOWED_MAGIC_PREFIXES = (
    b"\xff\xd8\xff",       # JPEG
    b"\x89PNG\r\n\x1a\n",  # PNG
    b"RIFF",               # WEBP
    b"GIF8",               # GIF
)
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
ALLOWED_BUCKETS = {"produtos", "promocoes"}


def validate_image_magic_bytes(raw: bytes) -> None:
    if len(raw) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Arquivo de imagem vazio.")
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Imagem excede o limite maximo de 5 MB.",
        )
    head = raw[:16]
    if head.startswith(b"RIFF") and b"WEBP" not in head:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Arquivo RIFF nao e WEBP valido.")
    if not any(head.startswith(prefix) for prefix in ALLOWED_MAGIC_PREFIXES):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Formato de arquivo invalido. Envie apenas JPEG, PNG, WEBP ou GIF real.",
        )


def convert_to_optimized_webp(raw: bytes, max_size: int = 800, quality: int = 82) -> bytes:
    try:
        with Image.open(io.BytesIO(raw)) as img:
            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
            img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
            out_buf = io.BytesIO()
            img.save(out_buf, format="WEBP", quality=quality, method=6)
            return out_buf.getvalue()
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nao foi possivel decodificar a imagem enviada.",
        ) from exc


@router.post("/upload", response_model=MediaUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_image(
    file: UploadFile = File(...),
    bucket: str = Query(default="produtos"),
    _admin: AdminUser = Depends(get_current_admin),
) -> MediaUploadResponse:
    if bucket not in ALLOWED_BUCKETS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Bucket de destino invalido.")

    raw = await file.read()
    validate_image_magic_bytes(raw)
    optimized = convert_to_optimized_webp(raw)

    settings = get_settings()
    target_dir: Path = settings.resolved_uploads_path / bucket
    target_dir.mkdir(parents=True, exist_ok=True)

    filename = f"prod_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}.webp"
    dest_path = target_dir / filename
    dest_path.write_bytes(optimized)

    return MediaUploadResponse(
        filename=filename,
        url=f"/uploads/{bucket}/{filename}",
        size_bytes=len(optimized),
        content_type="image/webp",
    )
