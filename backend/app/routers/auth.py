import hmac
import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from ..config import get_admin_credentials
from ..database import get_db
from ..models import User
from ..schemas import (
    AuthTokenOut,
    LoginRequest,
    SignUpRequest,
    SignUpResponseOut,
    UserOut,
)
from ..services.auth import (
    create_access_token,
    generate_unique_username,
    get_current_user,
    hash_password,
    validate_strong_password,
    verify_password,
)
from ..services.credits import (
    build_user_out,
    ensure_admin_user,
    ensure_daily_reset,
    get_today_str,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@router.post("/signup", response_model=SignUpResponseOut, status_code=201)
def signup(payload: SignUpRequest, db: Session = Depends(get_db)):
    settings = ensure_daily_reset(db)

    full_name = payload.full_name.strip()
    company_name = payload.company_name.strip()
    email = payload.email.strip().lower()

    if len(full_name) < 2:
        raise HTTPException(status_code=400, detail="Full name is required.")
    if len(company_name) < 2:
        raise HTTPException(status_code=400, detail="Company name is required.")
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    pw_err = validate_strong_password(payload.password)
    if pw_err:
        raise HTTPException(status_code=400, detail=pw_err)

    admin_email, _ = get_admin_credentials()
    if admin_email and email == admin_email.lower():
        raise HTTPException(status_code=400, detail="This email address is reserved.")

    existing_email = (
        db.query(User.id).filter(func.lower(User.email) == email).first()
    )
    if existing_email:
        raise HTTPException(
            status_code=400,
            detail="An account with this email already exists. Please log in.",
        )

    username = generate_unique_username(db, full_name, company_name)
    default_credits = settings.default_user_credits or 80

    user = User(
        full_name=full_name,
        company_name=company_name,
        email=email,
        username=username,
        password_hash=hash_password(payload.password),
        role="user",
        status="active",
        daily_credit_limit=default_credits,
        last_reset_date=get_today_str(),
    )
    db.add(user)
    db.flush()

    # New users start with 0 skills; they add their own skills on Lead Scraper
    db.commit()
    db.refresh(user)

    return SignUpResponseOut(
        username=user.username,
        full_name=user.full_name,
        company_name=user.company_name,
        email=user.email,
        daily_credit_limit=user.daily_credit_limit,
        status=user.status,
    )


@router.post("/login", response_model=AuthTokenOut)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    settings = ensure_daily_reset(db)

    identifier = payload.identifier.strip()
    password = payload.password
    if not identifier or not password:
        raise HTTPException(status_code=400, detail="Username/email and password are required.")

    admin_email, admin_password = get_admin_credentials()
    if admin_email and admin_password and identifier.lower() == admin_email.lower():
        if not hmac.compare_digest(password, admin_password):
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        admin_user = ensure_admin_user(db, settings)
        db.commit()
        db.refresh(admin_user)
        token = create_access_token(admin_user.id, "admin")
        return AuthTokenOut(
            access_token=token,
            user=build_user_out(db, admin_user),
        )

    user = (
        db.query(User)
        .filter(
            User.role != "admin",
            or_(
                func.lower(User.username) == identifier.lower(),
                func.lower(User.email) == identifier.lower(),
            ),
        )
        .first()
    )

    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Invalid username/email or password.",
        )

    if user.status != "active":
        raise HTTPException(
            status_code=403,
            detail="Your account has been disabled by the administrator.",
        )

    ensure_daily_reset(db, user)
    token = create_access_token(user.id, user.role)
    return AuthTokenOut(
        access_token=token,
        user=build_user_out(db, user),
    )


@router.get("/me", response_model=UserOut)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_daily_reset(db, current_user)
    return build_user_out(db, current_user)
