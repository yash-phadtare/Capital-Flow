from unittest import TestCase

from django.core.exceptions import ImproperlyConfigured

from .deployment import postgres_config


class HostedDatabaseTests(TestCase):
    def test_copy_formats(self):
        uri = "postgresql://example:p%40ss@db.example.org:5432/ledger?sslmode=require"
        for value in (uri, "  '" + uri + "'\n", 'DATABASE_URL="' + uri + '"',
                      "psql '" + uri + "'", uri.replace("postgresql:", "postgres:"),
                      uri.replace("postgresql:", "postgresql+psycopg:")):
            with self.subTest(value=value):
                db = postgres_config({"DATABASE_URL": value})
                self.assertEqual(db["ENGINE"], "django.db.backends.postgresql")
                self.assertEqual(db["PASSWORD"], "p@ss")
                self.assertEqual(db["HOST"], "db.example.org")
                self.assertEqual(db["OPTIONS"]["sslmode"], "require")

    def test_empty_primary(self):
        self.assertIsNone(postgres_config({}))
        db = postgres_config({"DATABASE_URL": "  ", "POSTGRES_URL": "postgres://db.example.org/ledger"})
        self.assertEqual(db["NAME"], "ledger")

    def test_invalid_primary_never_leaks_or_silently_switches_database(self):
        for value in ("https://secret.example.org", "postgresql://user:secret@host:bad/db",
                      "psql 'postgres://secret@host/db' -c query", "secret"):
            with self.assertRaises(ImproperlyConfigured) as err:
                postgres_config({"DATABASE_URL": value, "POSTGRES_URL": "postgres://host/other"})
            self.assertNotIn("secret", str(err.exception))
            self.assertIn("DATABASE_URL", str(err.exception))
