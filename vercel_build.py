"""Apply migrations to the database scoped to this deployment environment."""
import os

if __name__ == "__main__":
    os.environ["VERCEL"] = "1"
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "settings")
    import django
    from django.conf import settings
    from django.core.management import call_command

    django.setup()
    if settings.DEPLOYMENT_READY:
        call_command("migrate", interactive=False)
    else:
        print("Setup pending: configure DJANGO_SECRET_KEY and DATABASE_URL, then redeploy.")
