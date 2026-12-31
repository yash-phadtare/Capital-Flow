import os
import secrets
from pathlib import Path

BASE = Path(__file__).resolve().parent
WEB = BASE / "web"
PRIVATE = BASE / ".private"
WSGI_APPLICATION = "ledger.wsgi.application"
ON_VERCEL = os.getenv("VERCEL") == "1" or bool(os.getenv("VERCEL_ENV"))
ALLOWED_HOSTS = ["localhost", "127.0.0.1"]
DEPLOYMENT_READY = True

if ON_VERCEL:
    import dj_database_url
    from django.core.exceptions import ImproperlyConfigured

    hosts = [os.getenv(key, "") for key in (
        "VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"
    )]
    hosts.extend(os.getenv("DJANGO_ALLOWED_HOSTS", "").split(","))
    ALLOWED_HOSTS = [host.strip() for host in hosts if host.strip()] or [".vercel.app"]
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    database_url = os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL")
    SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "")
    DEPLOYMENT_READY = bool(SECRET_KEY and database_url)
    if DEPLOYMENT_READY:
        if not database_url.startswith(("postgres://", "postgresql://")):
            raise ImproperlyConfigured("Use a PostgreSQL DATABASE_URL on Vercel.")
        database = dj_database_url.parse(database_url, conn_max_age=0)
        options = database.setdefault("OPTIONS", {})
        options.setdefault("sslmode", "require")
        options["prepare_threshold"] = None
        database["DISABLE_SERVER_SIDE_CURSORS"] = True
        DATABASES = {"default": database}
    else:
        # Allow framework discovery, but never accept requests with transient state.
        SECRET_KEY = secrets.token_urlsafe(64)
        DATABASES = {"default": {"ENGINE": "django.db.backends.dummy"}}
else:
    PRIVATE.mkdir(mode=0o700, exist_ok=True)
    secret = PRIVATE / ".secret"
    if (BASE / "capital.sqlite3").exists() or (BASE / ".secret").exists():
        raise RuntimeError("Legacy data found. Stop both services and move the database and secret to .private before starting.")
    if (PRIVATE / "capital.sqlite3").exists() and not secret.exists():
        raise RuntimeError("Restore the missing Django secret from your private backup.")
    if not secret.exists():
        with secret.open("x") as f:
            f.write(secrets.token_urlsafe(64))
    SECRET_KEY = secret.read_text().strip()
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3",
                             "NAME": PRIVATE / "capital.sqlite3",
                             "OPTIONS": {"transaction_mode": "IMMEDIATE", "timeout": 10}}}

ROOT_URLCONF = "ledger.urls"
INSTALLED_APPS = ["django.contrib.auth", "django.contrib.contenttypes",
                  "django.contrib.sessions", "ledger"]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
SESSION_COOKIE_AGE = 86400
SESSION_COOKIE_SAMESITE = "Strict"
TIME_ZONE = "Asia/Kolkata"
DATA_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024
MEDIA_URL = "/media/"
STATIC_URL = "/static/"
