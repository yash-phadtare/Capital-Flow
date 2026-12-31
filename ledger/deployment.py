"""Parse hosted database settings without logging credentials."""
import re
from urllib.parse import urlsplit

import dj_database_url
from django.core.exceptions import ImproperlyConfigured


def postgres_config(env):
    for key in ("DATABASE_URL", "POSTGRES_URL"):
        value = env.get(key, "").strip()
        if not value:
            continue
        # Accept a copied dotenv assignment or a quoted psql argument as data.
        value = re.sub(r"^(?:(?:DATABASE_URL|POSTGRES_URL)\s*=\s*|psql\s+)", "", value).strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1].strip()
        if not value:
            continue
        value = re.sub(r"^postgres(?:ql)?(?:\+psycopg2?)?://", "postgresql://",
                       value, flags=re.IGNORECASE)
        if not value.startswith("postgresql://"):
            hint = ("An HTTPS dashboard or API link cannot connect to PostgreSQL."
                    if value.lower().startswith(("https://", "http://"))
                    else "Expected a PostgreSQL connection string.")
            raise ImproperlyConfigured(
                f"{key}: {hint} Copy the database provider's connection URI starting "
                "with postgresql:// or postgres://. Remove DATABASE_URL to use POSTGRES_URL."
            )
        try:
            parts = urlsplit(value)
            if not parts.hostname or parts.fragment or re.search(r"""[\s"'<>]""", value):
                raise ValueError
            db = dj_database_url.parse(value, conn_max_age=0)
        except ValueError:
            raise ImproperlyConfigured(
                f"{key}: malformed PostgreSQL URI. Check the host, port and URL encoding."
            ) from None
        options = db.setdefault("OPTIONS", {})
        options.setdefault("sslmode", "require")
        options["prepare_threshold"] = None
        db["DISABLE_SERVER_SIDE_CURSORS"] = True
        return db
    return None
