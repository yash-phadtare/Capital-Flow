"""Django WSGI application for Waitress and Vercel."""
import os

from django.conf import settings
from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "settings")
application = get_wsgi_application()

if not settings.DEPLOYMENT_READY:
    def application(environ, start_response):
        start_response("503 Service Unavailable", [
            ("Content-Type", "text/plain; charset=utf-8"), ("Cache-Control", "no-store")
        ])
        return [b"Capital Flow setup incomplete. Configure DJANGO_SECRET_KEY and DATABASE_URL in Vercel and redeploy."]
