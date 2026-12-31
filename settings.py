import secrets
from pathlib import Path

BASE = Path(__file__).resolve().parent
WEB = BASE / "web"
PRIVATE = BASE / ".private"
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
ALLOWED_HOSTS = ["localhost", "127.0.0.1"]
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
DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3",
                         "NAME": PRIVATE / "capital.sqlite3",
                         "OPTIONS": {"transaction_mode": "IMMEDIATE", "timeout": 10}}}
SESSION_COOKIE_AGE = 86400
SESSION_COOKIE_SAMESITE = "Strict"
TIME_ZONE = "Asia/Kolkata"
DATA_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024
MEDIA_URL = "/media/"
STATIC_URL = "/static/"
