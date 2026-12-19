from dataclasses import dataclass


@dataclass(frozen=True)
class PlatformSpec:
    name: str
    category: str
    researcher_group: str  # "job_freelance" | "social"
    site_clause: str
    domains: tuple[str, ...]
    scrapeable: bool


PLATFORMS: tuple[PlatformSpec, ...] = (
    # Freelance & Job Boards (16)
    PlatformSpec("Fiverr", "Freelance Marketplaces", "job_freelance", "site:fiverr.com", ("fiverr.com",), True),
    PlatformSpec("Freelancer.com", "Freelance Marketplaces", "job_freelance", "site:freelancer.com", ("freelancer.com", "freelancer.pk", "freelancer.in"), True),
    PlatformSpec("PeoplePerHour", "Freelance Marketplaces", "job_freelance", "site:peopleperhour.com", ("peopleperhour.com",), True),
    PlatformSpec("Guru.com", "Freelance Marketplaces", "job_freelance", "site:guru.com", ("guru.com",), True),
    PlatformSpec("Truelancer", "Freelance Marketplaces", "job_freelance", "site:truelancer.com", ("truelancer.com",), True),
    PlatformSpec("Contra", "Freelance Marketplaces", "job_freelance", "site:contra.com", ("contra.com",), True),
    PlatformSpec("Jobbers", "Freelance Marketplaces", "job_freelance", "site:jobbers.io", ("jobbers.io",), True),
    PlatformSpec("ProBlogger Job Board", "Job Boards & Local Leads", "job_freelance", "site:problogger.com", ("problogger.com",), True),
    PlatformSpec("Craigslist", "Job Boards & Local Leads", "job_freelance", "site:craigslist.org", ("craigslist.org",), True),
    PlatformSpec("Gumtree", "Job Boards & Local Leads", "job_freelance", "site:gumtree.com", ("gumtree.com", "gumtree.com.au"), True),
    PlatformSpec("Airtasker", "Job Boards & Local Leads", "job_freelance", "site:airtasker.com", ("airtasker.com",), True),
    PlatformSpec("WorkChest", "Job Boards & Local Leads", "job_freelance", "site:workchest.com", ("workchest.com",), True),
    PlatformSpec("Rozee.pk", "Job Boards & Local Leads", "job_freelance", "site:rozee.pk", ("rozee.pk",), True),
    PlatformSpec("Behance", "Design & Creative", "job_freelance", "site:behance.net", ("behance.net",), True),
    PlatformSpec("Dribbble", "Design & Creative", "job_freelance", "site:dribbble.com", ("dribbble.com",), True),
    PlatformSpec("99designs", "Design & Creative", "job_freelance", "site:99designs.com", ("99designs.com", "99designs.co.uk"), True),
    # Social & Communities (7)
    PlatformSpec("Reddit", "Social & Communities", "social", "site:reddit.com", ("reddit.com",), True),
    PlatformSpec("X (Twitter)", "Social & Communities", "social", "(site:x.com OR site:twitter.com)", ("x.com", "twitter.com"), False),
    PlatformSpec("Facebook", "Social & Communities", "social", "site:facebook.com", ("facebook.com", "fb.com"), False),
    PlatformSpec("LinkedIn", "Social & Communities", "social", "site:linkedin.com/posts", ("linkedin.com",), False),
    PlatformSpec("YouTube", "Social & Communities", "social", "site:youtube.com", ("youtube.com", "youtu.be"), True),
    PlatformSpec("TikTok", "Social & Communities", "social", "site:tiktok.com", ("tiktok.com",), False),
    PlatformSpec("Instagram", "Social & Communities", "social", "site:instagram.com", ("instagram.com",), False),
)

PLATFORM_BY_NAME: dict[str, PlatformSpec] = {p.name: p for p in PLATFORMS}

JOB_FREELANCE_BATCHES: tuple[tuple[str, ...], ...] = (
    ("Freelancer.com", "PeoplePerHour", "ProBlogger Job Board", "Craigslist", "WorkChest", "Contra"),
    ("Fiverr", "Guru.com", "Truelancer", "Gumtree", "Airtasker", "Rozee.pk"),
    ("Jobbers", "Behance", "Dribbble", "99designs", "Freelancer.com", "ProBlogger Job Board"),
)

SOCIAL_BATCHES: tuple[tuple[str, ...], ...] = (
    ("Reddit", "LinkedIn", "X (Twitter)", "Facebook"),
    ("Reddit", "YouTube", "TikTok", "Instagram"),
    ("LinkedIn", "Facebook", "Reddit", "YouTube"),
)


def detect_platform(url: str) -> str:
    lowered = (url or "").lower()
    if "upwork.com" in lowered:
        return "Upwork"
    for spec in PLATFORMS:
        if any(domain in lowered for domain in spec.domains):
            return spec.name
    return "Other"


def is_scrapeable_url(url: str) -> bool:
    lowered = (url or "").lower()
    for spec in PLATFORMS:
        if any(domain in lowered for domain in spec.domains):
            return spec.scrapeable
    return True
