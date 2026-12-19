from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

from .config import get_database_url

DATABASE_URL = get_database_url()

database_url_lower = DATABASE_URL.lower()
if database_url_lower.startswith("postgres"):
    scheme, separator, remainder = DATABASE_URL.partition("://")
    scheme_lower = scheme.lower()
    if separator and (
        scheme_lower in {"postgres", "postgresql", "postgresql+psycopg2"}
        or (
            scheme_lower.startswith("postgresql+")
            and scheme_lower != "postgresql+psycopg2"
        )
    ):
        DATABASE_URL = f"postgresql+psycopg2://{remainder}"
    else:
        raise ValueError("DATABASE_URL must use a PostgreSQL or SQLite URL")
    engine = create_engine(DATABASE_URL, pool_pre_ping=True)
elif database_url_lower.startswith("sqlite") or not DATABASE_URL:
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
    )
else:
    raise ValueError(
        "DATABASE_URL must use a PostgreSQL or SQLite URL"
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def _has_single_col_unique(conn, table: str, col_name: str) -> bool:
    indexes = conn.execute(text(f"PRAGMA index_list({table})")).fetchall()
    for idx in indexes:
        # idx = (seq, name, unique, origin, partial)
        if not idx[2]:
            continue
        idx_name = idx[1]
        cols = conn.execute(text(f"PRAGMA index_info('{idx_name}')")).fetchall()
        if len(cols) == 1 and cols[0][2] == col_name:
            return True
    return False


def ensure_sqlite_migrations(target_engine=None) -> None:
    """Safely migrate pre-existing SQLite tables to multi-user schema without losing data."""
    eng = target_engine or engine
    if eng.dialect.name != "sqlite":
        return

    with eng.begin() as conn:
        # 1. Settings table migration
        settings_cols = {
            row[1] for row in conn.execute(text("PRAGMA table_info(settings)")).fetchall()
        }
        if settings_cols and "default_user_credits" not in settings_cols:
            conn.execute(
                text("ALTER TABLE settings ADD COLUMN default_user_credits INTEGER NOT NULL DEFAULT 80")
            )

        # 2. Skills table migration (user_id + composite unique (user_id, name))
        skill_cols = {
            row[1] for row in conn.execute(text("PRAGMA table_info(skills)")).fetchall()
        }
        if skill_cols and (
            "user_id" not in skill_cols or _has_single_col_unique(conn, "skills", "name")
        ):
            user_id_expr = "COALESCE(user_id, 1)" if "user_id" in skill_cols else "1"
            conn.execute(text("PRAGMA foreign_keys=OFF"))
            conn.execute(
                text(
                    """
                    CREATE TABLE skills_new (
                        id INTEGER NOT NULL PRIMARY KEY,
                        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        name VARCHAR NOT NULL,
                        custom_query VARCHAR,
                        allocated_credits INTEGER NOT NULL DEFAULT 0,
                        used_today INTEGER NOT NULL DEFAULT 0,
                        is_custom_locked BOOLEAN NOT NULL DEFAULT 0,
                        is_active BOOLEAN NOT NULL DEFAULT 1,
                        CONSTRAINT uq_skills_user_name UNIQUE (user_id, name)
                    )
                    """
                )
            )
            conn.execute(
                text(
                    f"""
                    INSERT INTO skills_new (id, user_id, name, custom_query, allocated_credits, used_today, is_custom_locked, is_active)
                    SELECT id, {user_id_expr}, name, custom_query, allocated_credits, used_today, is_custom_locked, is_active
                    FROM skills
                    """
                )
            )
            conn.execute(text("DROP TABLE skills"))
            conn.execute(text("ALTER TABLE skills_new RENAME TO skills"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_skills_user_id ON skills (user_id)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_skills_name ON skills (name)"))
            conn.execute(text("PRAGMA foreign_keys=ON"))

        # 3. Leads table migration (user_id + contact fields + is_archived + composite unique)
        lead_cols = {
            row[1] for row in conn.execute(text("PRAGMA table_info(leads)")).fetchall()
        }
        if lead_cols and (
            "user_id" not in lead_cols
            or "is_archived" not in lead_cols
            or "linkedin_url" not in lead_cols
            or "website_url" not in lead_cols
            or _has_single_col_unique(conn, "leads", "post_url")
        ):
            user_id_expr = "COALESCE(user_id, 1)" if "user_id" in lead_cols else "1"
            comp_expr = "company_name" if "company_name" in lead_cols else "NULL"
            phone_expr = "contact_phone" if "contact_phone" in lead_cols else "NULL"
            email_expr = "contact_email" if "contact_email" in lead_cols else "NULL"
            li_expr = "linkedin_url" if "linkedin_url" in lead_cols else "NULL"
            web_expr = "website_url" if "website_url" in lead_cols else "NULL"
            arch_expr = "COALESCE(is_archived, 0)" if "is_archived" in lead_cols else "0"

            conn.execute(text("PRAGMA foreign_keys=OFF"))
            conn.execute(
                text(
                    """
                    CREATE TABLE leads_new (
                        id INTEGER NOT NULL PRIMARY KEY,
                        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        skill_id INTEGER NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
                        platform VARCHAR NOT NULL,
                        client_name VARCHAR NOT NULL,
                        company_name VARCHAR,
                        contact_phone VARCHAR,
                        contact_email VARCHAR,
                        linkedin_url VARCHAR,
                        website_url VARCHAR,
                        requirement_summary TEXT NOT NULL,
                        contact_clues VARCHAR NOT NULL,
                        match_score INTEGER NOT NULL,
                        post_url VARCHAR NOT NULL,
                        post_date VARCHAR NOT NULL DEFAULT 'Recent',
                        is_archived BOOLEAN NOT NULL DEFAULT 0,
                        created_at DATETIME NOT NULL,
                        CONSTRAINT uq_leads_user_post_url UNIQUE (user_id, post_url)
                    )
                    """
                )
            )
            conn.execute(
                text(
                    f"""
                    INSERT INTO leads_new (
                        id, user_id, skill_id, platform, client_name,
                        company_name, contact_phone, contact_email, linkedin_url, website_url,
                        requirement_summary, contact_clues, match_score, post_url, post_date,
                        is_archived, created_at
                    )
                    SELECT
                        id, {user_id_expr}, skill_id, platform, client_name,
                        {comp_expr}, {phone_expr}, {email_expr}, {li_expr}, {web_expr},
                        requirement_summary, contact_clues, match_score, post_url, post_date,
                        {arch_expr}, created_at
                    FROM leads
                    """
                )
            )
            conn.execute(text("DROP TABLE leads"))
            conn.execute(text("ALTER TABLE leads_new RENAME TO leads"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_user_id ON leads (user_id)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_skill_id ON leads (skill_id)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_post_url ON leads (post_url)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_is_archived ON leads (is_archived)"))
            conn.execute(text("PRAGMA foreign_keys=ON"))


        # 4. Add location column to leads if missing
        lead_cols_after = {
            row[1] for row in conn.execute(text("PRAGMA table_info(leads)")).fetchall()
        }
        if lead_cols_after and "location" not in lead_cols_after:
            conn.execute(text("ALTER TABLE leads ADD COLUMN location VARCHAR"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_location ON leads (location)"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
