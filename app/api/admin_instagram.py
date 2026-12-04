"""Admin endpoints for Instagram club accounts and low-confidence event queue."""

import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..core.auth import get_current_admin
from ..core.database import get_db
from ..models.instagram import InstagramAccount, InstagramCandidate
from ..services.event_ingestion import EventIngestion, ScrapedEvent

router = APIRouter(
    prefix="/api/admin/instagram",
    tags=["admin-instagram"],
    dependencies=[Depends(get_current_admin)],
)


class AccountStatusUpdate(BaseModel):
    status: Literal["candidate", "active", "blocked"]
    university: str | None = None
    city: str | None = None


class AccountCreate(BaseModel):
    handle: str
    university: str | None = None
    city: str | None = None
    status: Literal["candidate", "active"] = "active"


@router.get("/accounts")
def list_accounts(status: str | None = None, db: Session = Depends(get_db)):
    q = db.query(InstagramAccount)
    if status:
        q = q.filter(InstagramAccount.status == status)
    return [
        {
            "id": a.id,
            "handle": a.handle,
            "university": a.university,
            "city": a.city,
            "status": a.status,
            "discovered_via": a.discovered_via,
            "fail_count": a.fail_count,
            "last_scraped_at": a.last_scraped_at,
        }
        for a in q.order_by(InstagramAccount.id.desc()).all()
    ]


@router.post("/accounts")
def create_account(body: AccountCreate, db: Session = Depends(get_db)):
    handle = body.handle.strip().lstrip("@").lower()
    if not handle:
        raise HTTPException(status_code=400, detail="Handle required")
    existing = db.query(InstagramAccount).filter(InstagramAccount.handle == handle).first()
    if existing:
        raise HTTPException(status_code=409, detail="Account already exists")
    acc = InstagramAccount(
        handle=handle,
        university=body.university,
        city=body.city,
        status=body.status,
        discovered_via="admin",
    )
    db.add(acc)
    db.commit()
    db.refresh(acc)
    return {"id": acc.id, "handle": acc.handle, "status": acc.status}


@router.patch("/accounts/{account_id}")
def update_account(
    account_id: int, body: AccountStatusUpdate, db: Session = Depends(get_db)
):
    acc = db.query(InstagramAccount).filter(InstagramAccount.id == account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")
    acc.status = body.status
    if body.university is not None:
        acc.university = body.university
    if body.city is not None:
        acc.city = body.city
    db.commit()
    return {"id": acc.id, "handle": acc.handle, "status": acc.status}


@router.get("/candidates")
def list_candidates(status: str = "pending", db: Session = Depends(get_db)):
    rows = (
        db.query(InstagramCandidate)
        .filter(InstagramCandidate.status == status)
        .order_by(InstagramCandidate.id.desc())
        .all()
    )
    return [
        {
            "id": c.id,
            "post_url": c.post_url,
            "raw_caption": c.raw_caption,
            "ocr_text": c.ocr_text,
            "extracted": json.loads(c.extracted_json) if c.extracted_json else None,
            "confidence": c.confidence,
            "status": c.status,
        }
        for c in rows
    ]


@router.post("/candidates/{candidate_id}/approve")
def approve_candidate(candidate_id: int, db: Session = Depends(get_db)):
    cand = db.query(InstagramCandidate).filter(InstagramCandidate.id == candidate_id).first()
    if not cand:
        raise HTTPException(status_code=404, detail="Candidate not found")
    data = json.loads(cand.extracted_json or "{}")
    if not data.get("title"):
        raise HTTPException(status_code=400, detail="Candidate has no title")
    event = ScrapedEvent(
        title=data["title"],
        url=cand.post_url,
        source="Instagram Kulüpleri",
        description=(cand.raw_caption or "")[:1000] or None,
        date=data.get("date_start"),
        application_deadline=data.get("deadline"),
        location=data.get("location"),
        confidence=cand.confidence,
        is_verified=True,
    )
    EventIngestion(lambda: db).ingest([event])
    cand.status = "approved"
    db.commit()
    return {"id": cand.id, "status": cand.status}


@router.post("/candidates/{candidate_id}/reject")
def reject_candidate(candidate_id: int, db: Session = Depends(get_db)):
    cand = db.query(InstagramCandidate).filter(InstagramCandidate.id == candidate_id).first()
    if not cand:
        raise HTTPException(status_code=404, detail="Candidate not found")
    cand.status = "rejected"
    db.commit()
    return {"id": cand.id, "status": cand.status}
