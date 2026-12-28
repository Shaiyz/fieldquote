from fastapi import Depends, HTTPException, Request

from app import db, security


def current_user(request: Request) -> dict:
    u = security.user_for(request.cookies.get(security.SESSION_COOKIE))
    if not u:
        raise HTTPException(status_code=401, detail="signed_out")
    return u


def member(user: dict = Depends(current_user)) -> dict:
    """Owner or tech of a company. Techs can quote and log job costs; settings and billing stay with the owner."""
    if not user["business_id"]:
        raise HTTPException(status_code=409, detail="no_business")
    return user


def owner(user: dict = Depends(member)) -> dict:
    if user["role"] != "owner":
        raise HTTPException(status_code=403, detail="owner_only")
    return user


def business(user: dict) -> dict:
    return db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"])
