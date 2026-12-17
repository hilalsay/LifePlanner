"""Google's book covers and profile pictures, fetched by the server so that the browser never contacts Google."""
import uuid
from urllib.parse import urljoin, urlsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.dependencies import get_current_user_id
from app.security import sniff_image

router = APIRouter(prefix="/images", tags=["images"])

HOSTS = {"lh3.googleusercontent.com", "books.google.com", "books.googleusercontent.com"}
MAX_BYTES = 2 * 1024 * 1024
TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp"}


def allowed(url: str) -> bool:
    try:
        u = urlsplit(url)
        return u.scheme == "https" and u.netloc in HOSTS  # netloc: no port, no user name
    except ValueError:
        return False


async def _fetch(url: str) -> bytes:
    async with httpx.AsyncClient(timeout=10, follow_redirects=False) as client:
        for _ in range(4):
            if not allowed(url):
                raise HTTPException(400, "Image address not allowed")
            async with client.stream("GET", url) as resp:
                if resp.is_redirect:
                    url = urljoin(url, resp.headers.get("location", ""))
                    continue
                if not resp.is_success:
                    raise HTTPException(404, "Image not found")
                data = bytearray()
                async for part in resp.aiter_bytes():
                    data += part
                    if len(data) > MAX_BYTES:
                        raise HTTPException(404, "Image too large")
                return bytes(data)
    raise HTTPException(404, "Image not found")


@router.get("")
async def google_image(url: str = Query(max_length=600), _: uuid.UUID = Depends(get_current_user_id)):
    if not allowed(url):
        raise HTTPException(400, "Image address not allowed")
    try:
        data = await _fetch(url)
    except httpx.HTTPError:
        raise HTTPException(502, "Image unavailable")
    return Response(data, media_type=TYPES[sniff_image(data)], headers={
        "Cache-Control": "private, max-age=604800",
        "Content-Security-Policy": "default-src 'none'; sandbox",
    })
