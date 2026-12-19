from datetime import date, timedelta
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, ensure_sqlite_migrations, get_db
from app.main import app
from app.models import Lead, Settings, Skill, User
from app.schemas import EnrichedLeadItem, FollowUpContactResult, VerifiedLeadItem
from app.services.credits import seed_initial_data
from app.services.platforms import PLATFORMS, detect_platform
from app.services.serper import resolve_google_redirect_url


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_leads.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_migrations(engine)

    monkeypatch.setenv("SERPER_API_KEY", "env_serper_12345678")
    monkeypatch.setenv("GEMINI_API_KEY", "env_gemini_12345678")
    monkeypatch.setenv("ADMIN_EMAIL", "admin@test.local")
    monkeypatch.setenv("ADMIN_PASSWORD", "AdminPass123!")
    monkeypatch.setenv("JWT_SECRET", "test-secret-key-for-jwt-signing")

    db = TestingSessionLocal()
    seed_initial_data(db)
    db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client, TestingSessionLocal

    app.dependency_overrides.clear()


def _admin_headers(test_client) -> dict[str, str]:
    res = test_client.post(
        "/api/auth/login",
        json={"identifier": "admin@test.local", "password": "AdminPass123!"},
    )
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _signup_and_login(test_client, full_name: str, company: str, email: str, password: str):
    signup_res = test_client.post(
        "/api/auth/signup",
        json={
            "full_name": full_name,
            "company_name": company,
            "email": email,
            "password": password,
        },
    )
    assert signup_res.status_code == 201
    username = signup_res.json()["username"]
    assert signup_res.json()["daily_credit_limit"] == 80
    assert signup_res.json()["status"] == "active"

    login_res = test_client.post(
        "/api/auth/login",
        json={"identifier": username, "password": password},
    )
    assert login_res.status_code == 200
    body = login_res.json()
    return body["user"], {"Authorization": f"Bearer {body['access_token']}"}


def test_unauthenticated_access_blocked(client):
    test_client, _ = client
    assert test_client.get("/api/overview").status_code == 401
    assert test_client.get("/api/leads").status_code == 401
    assert test_client.get("/api/admin/users").status_code == 401
    assert test_client.get("/api/admin/dashboard").status_code == 401


def test_signup_username_generation_user_restrictions_and_isolation(client):
    test_client, _ = client

    # Weak passwords rejected (both <8 chars -> 422 and missing digit -> 400)
    weak_short = test_client.post(
        "/api/auth/signup",
        json={
            "full_name": "Ali Khan",
            "company_name": "Plutex",
            "email": "ali@plutex.io",
            "password": "short",
        },
    )
    assert weak_short.status_code in (400, 422)

    weak_nodigit = test_client.post(
        "/api/auth/signup",
        json={
            "full_name": "Ali Khan",
            "company_name": "Plutex",
            "email": "ali@plutex.io",
            "password": "weakpassword",
        },
    )
    assert weak_nodigit.status_code == 400

    # User 1 signs up and logs in via generated username
    user1, headers1 = _signup_and_login(
        test_client, "Ali Khan", "Plutex", "ali@plutex.io", "StrongPass1!"
    )
    assert user1["role"] == "user"
    assert user1["username"].startswith("ali_plutex")

    # Regular user starts with 80 credits and ZERO default skills
    ov1 = test_client.get("/api/overview", headers=headers1).json()
    assert ov1["credits"]["daily_total_credits"] == 80
    assert ov1["skills"] == []

    # Regular user CANNOT access admin endpoints
    assert test_client.get("/api/admin/dashboard", headers=headers1).status_code == 403
    assert test_client.get("/api/admin/users", headers=headers1).status_code == 403
    assert (
        test_client.put(
            "/api/admin/settings",
            json={"daily_total_credits": 200},
            headers=headers1,
        ).status_code
        == 403
    )

    # Regular user adds their own skill -> gets all 80 credits
    add_res = test_client.post(
        "/api/skills",
        json={"name": "Shopify Development"},
        headers=headers1,
    )
    assert add_res.status_code == 201
    assert [s["name"] for s in add_res.json()["skills"]] == ["Shopify Development"]
    assert [s["allocated_credits"] for s in add_res.json()["skills"]] == [80]
    u1_skill_id = add_res.json()["skills"][0]["id"]

    # User 2 signs up -> completely isolated workspace with 0 skills
    user2, headers2 = _signup_and_login(
        test_client, "Sara Ahmed", "NovaTech", "sara@novatech.io", "StrongPass2!"
    )
    assert test_client.get("/api/overview", headers=headers2).json()["skills"] == []

    # User 1 scrapes with location + 12h filter
    raw_1 = [
        {
            "index": 0,
            "title": "Need Next.js SaaS build in Brampton",
            "link": "https://www.linkedin.com/posts/client-abc",
            "snippet": "Looking for agency in Brampton, ON, email buyer@acme.io",
            "date": "4 hours ago",
        }
    ]
    verified_1 = [
        VerifiedLeadItem(
            index=0,
            is_genuine_client=True,
            match_score=92,
            client_name="Acme Buyer",
            contact_email="buyer@acme.io",
            requirement_summary="Needs Next.js SaaS build in Brampton, ON.",
        )
    ]
    with patch("app.routers.public.run_dual_researchers", return_value=raw_1) as r_mock, patch(
        "app.routers.public.verify_leads_with_gemini", return_value=verified_1
    ):
        scrape_res = test_client.post(
            f"/api/scrape/{u1_skill_id}",
            json={
                "time_filter": "12h",
                "platform": "LinkedIn",
                "location": "Brampton, ON, Canada",
            },
            headers=headers1,
        )
        assert scrape_res.status_code == 200
        assert r_mock.call_args.kwargs["date_range"] == "12h"
        assert r_mock.call_args.kwargs["location"] == "Brampton, ON, Canada"
        assert scrape_res.json()["verified_saved_count"] == 1
        lead = scrape_res.json()["new_leads"][0]
        assert lead["location"] == "Brampton, ON, Canada"
        lead_id = lead["id"]

    # Location & 12h GET filter works
    loc_hits = test_client.get(
        f"/api/leads?skill_id={u1_skill_id}&date_range=12h&location=Brampton,%20ON,%20Canada",
        headers=headers1,
    ).json()
    assert len(loc_hits) == 1
    loc_miss = test_client.get(
        f"/api/leads?skill_id={u1_skill_id}&date_range=12h&location=Tokyo",
        headers=headers1,
    ).json()
    assert len(loc_miss) == 0

    # User 2 cannot see or delete User 1's lead or use User 1's skill
    assert len(test_client.get("/api/leads/history", headers=headers2).json()) == 0
    assert test_client.delete(f"/api/leads/{lead_id}", headers=headers2).status_code == 403
    assert (
        test_client.post(
            f"/api/scrape/{u1_skill_id}",
            json={"date_range": "7d"},
            headers=headers2,
        ).status_code
        == 403
    )

    # Admin history defaults to owner='mine' (0 clutter from User 1), and owner='all' sees User 1's lead
    admin_hdrs = _admin_headers(test_client)
    assert len(test_client.get("/api/leads/history", headers=admin_hdrs).json()) == 0
    assert len(test_client.get("/api/leads/history?owner=all", headers=admin_hdrs).json()) == 1


def test_admin_accounts_credit_update_and_disable_enable_user(client):
    test_client, _ = client
    admin_hdrs = _admin_headers(test_client)

    user1, user1_hdrs = _signup_and_login(
        test_client, "Zain Malik", "ByteCraft", "zain@bytecraft.io", "SecurePass9!"
    )
    # Add two skills for user1 so we verify rebalancing from 80 -> 100
    test_client.post("/api/skills", json={"name": "SEO"}, headers=user1_hdrs)
    test_client.post("/api/skills", json={"name": "Web Design"}, headers=user1_hdrs)

    # Admin sees registered user in /api/admin/users
    users = test_client.get("/api/admin/users", headers=admin_hdrs).json()
    assert len(users) == 1
    assert users[0]["username"] == user1["username"]
    assert users[0]["daily_credit_limit"] == 80
    assert users[0]["status"] == "active"

    # Admin updates user's daily credits from 80 -> 100
    upd_cred = test_client.patch(
        f"/api/admin/users/{user1['id']}/credits",
        json={"daily_credit_limit": 100},
        headers=admin_hdrs,
    )
    assert upd_cred.status_code == 200
    assert upd_cred.json()["daily_credit_limit"] == 100

    user1_ov = test_client.get("/api/overview", headers=user1_hdrs).json()
    assert user1_ov["credits"]["daily_total_credits"] == 100
    assert [s["allocated_credits"] for s in user1_ov["skills"]] == [50, 50]

    # Admin disables user ("Dukaan Band")
    dis_res = test_client.patch(
        f"/api/admin/users/{user1['id']}/status",
        json={"status": "disabled"},
        headers=admin_hdrs,
    )
    assert dis_res.status_code == 200
    assert dis_res.json()["status"] == "disabled"

    # Existing JWT immediately blocked & login blocked with clear message
    me_blocked = test_client.get("/api/auth/me", headers=user1_hdrs)
    assert me_blocked.status_code == 403
    assert "disabled" in me_blocked.json()["detail"].lower()

    login_blocked = test_client.post(
        "/api/auth/login",
        json={"identifier": user1["username"], "password": "SecurePass9!"},
    )
    assert login_blocked.status_code == 403
    assert "disabled" in login_blocked.json()["detail"].lower()

    # Admin re-enables user ("Dukaan Chalu") -> login succeeds again
    en_res = test_client.patch(
        f"/api/admin/users/{user1['id']}/status",
        json={"status": "active"},
        headers=admin_hdrs,
    )
    assert en_res.status_code == 200
    login_ok = test_client.post(
        "/api/auth/login",
        json={"identifier": user1["username"], "password": "SecurePass9!"},
    )
    assert login_ok.status_code == 200


def test_admin_seed_83_rebalance_and_api_keys(client):
    test_client, _ = client
    admin_hdrs = _admin_headers(test_client)

    ov = test_client.get("/api/overview", headers=admin_hdrs).json()
    assert ov["credits"]["daily_total_credits"] == 83
    assert [s["allocated_credits"] for s in ov["skills"]] == [21, 21, 21, 20]

    dash = test_client.get("/api/admin/dashboard", headers=admin_hdrs).json()
    assert dash["settings"]["serper_api_key"]["source"] == "env"
    assert dash["settings"]["gemini_api_key"]["source"] == "env"
    assert dash["settings"]["default_user_credits"] == 80

    # Update daily goal to 100 and override serper key
    upd = test_client.put(
        "/api/admin/settings",
        json={"daily_total_credits": 100, "serper_api_key": "db_serper_9999"},
        headers=admin_hdrs,
    )
    assert upd.status_code == 200
    assert [s["allocated_credits"] for s in upd.json()["skills"]] == [25, 25, 25, 25]
    assert upd.json()["settings"]["serper_api_key"]["source"] == "database"


def test_scrape_pipeline_archiving_stage2_and_quota_gate(client):
    test_client, _ = client
    admin_hdrs = _admin_headers(test_client)

    assert len(PLATFORMS) == 23
    assert detect_platform("https://www.reddit.com/r/forhire/comments/abc") == "Reddit"
    assert detect_platform("https://problogger.com/jobs/job/123") == "ProBlogger Job Board"
    assert (
        resolve_google_redirect_url(
            "https://www.google.com/url?q=https://www.reddit.com/r/forhire/comments/abc"
        )
        == "https://www.reddit.com/r/forhire/comments/abc"
    )

    # Set admin skill 1 limit to 1 to verify Quota Gate
    test_client.patch(
        "/api/admin/skills/1",
        json={"allocated_credits": 1},
        headers=admin_hdrs,
    )

    raw_1 = [
        {
            "index": 0,
            "title": "Need Shopify website redesign",
            "link": "https://www.reddit.com/r/forhire/comments/xyz",
            "snippet": "Looking for Shopify expert, budget $2k.",
            "date": "1 day ago",
        },
        {
            "index": 1,
            "title": "[For Hire] Web Developer",
            "link": "https://www.reddit.com/r/forhire/comments/seller",
            "snippet": "I will build your site.",
            "date": "1 day ago",
        },
    ]
    verified_1 = [
        VerifiedLeadItem(
            index=0,
            is_genuine_client=True,
            match_score=88,
            client_name="Sarah Jenkins",
            company_name="Peak Goods LLC",
            requirement_summary="Needs a Shopify website redesign.",
        ),
        VerifiedLeadItem(
            index=1,
            is_genuine_client=False,
            match_score=15,
            client_name="Seller",
            requirement_summary="Self promotion.",
        ),
    ]
    enriched_1 = [
        EnrichedLeadItem(
            index=0,
            client_name="Sarah Jenkins",
            company_name="Peak Goods LLC",
            post_url="https://www.reddit.com/r/forhire/comments/xyz",
            platform="Reddit",
            requirement_summary="Needs a full Shopify Plus storefront redesign.",
            match_score=94,
        )
    ]
    followup_1 = FollowUpContactResult(
        contact_phone="+1-555-019-2834",
        contact_email="sarah@peakgoods.example",
        linkedin_url="https://linkedin.com/in/sarah-jenkins",
        website_url="https://peakgoods.example",
    )

    with patch("app.routers.public.run_dual_researchers", return_value=raw_1), patch(
        "app.routers.public.verify_leads_with_gemini", return_value=verified_1
    ), patch(
        "app.routers.public.scrape_page_content",
        return_value="Peak Goods LLC hiring Shopify agency.",
    ), patch(
        "app.routers.public.enrich_qualified_leads_with_gemini",
        return_value=enriched_1,
    ), patch(
        "app.routers.public.search_followup_contact",
        return_value=[{"title": "Peak Goods", "link": "https://peakgoods.example", "snippet": "sarah@peakgoods.example"}],
    ), patch(
        "app.routers.public.extract_followup_contact_with_gemini",
        return_value=followup_1,
    ):
        res = test_client.post(
            "/api/scrape/1",
            json={"date_range": "7d", "platform": "Reddit"},
            headers=admin_hdrs,
        )
        assert res.status_code == 200
        lead = res.json()["new_leads"][0]
        assert lead["contact_phone"] == "+1-555-019-2834"
        assert lead["contact_email"] == "sarah@peakgoods.example"

        # 2nd scrape hits Quota Gate (429)
        blocked = test_client.post(
            "/api/scrape/1",
            json={"date_range": "7d"},
            headers=admin_hdrs,
        )
        assert blocked.status_code == 429
        assert blocked.json()["quota_reached"] is True

    # Admin can delete lead via DELETE /api/leads/{id}
    del_res = test_client.delete(f"/api/leads/{lead['id']}", headers=admin_hdrs)
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True


def test_automatic_midnight_reset(client):
    test_client, SessionFactory = client
    admin_hdrs = _admin_headers(test_client)

    yesterday = (date.today() - timedelta(days=1)).isoformat()
    db = SessionFactory()
    settings = db.query(Settings).filter(Settings.id == 1).first()
    settings.last_reset_date = yesterday
    db.query(User).update({User.last_reset_date: yesterday})
    skill = db.query(Skill).filter(Skill.id == 1).first()
    skill.used_today = 15
    db.commit()
    db.close()

    overview = test_client.get("/api/overview", headers=admin_hdrs).json()
    assert overview["credits"]["last_reset_date"] == date.today().isoformat()
    assert overview["credits"]["total_used_today"] == 0
    assert overview["skills"][0]["used_today"] == 0
