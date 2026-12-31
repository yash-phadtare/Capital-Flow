import json
import re
from decimal import Decimal

from django.conf import settings
from django.contrib import auth
from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.urls import path, re_path
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST
from django.views.static import serve

from .models import Account
from .services import Conflict, clean, snapshot, update


def error(message, status=400):
    return JsonResponse({"error": message}, status=status)


@never_cache
@require_GET
def state(request):
    result = {"csrf": get_token(request), "user": None}
    if request.user.is_authenticated:
        user = request.user
        result["user"] = {"username": user.username, "name": user.first_name}
        with transaction.atomic():
            result.update(snapshot(user.account))
    return JsonResponse(result)


def identify(request, data, action):
    username = clean(data["username"], 20).lower()
    password = data["password"]
    if not re.fullmatch(r"[a-z0-9_]{3,20}", username) or not isinstance(password, str) or len(password) > 256:
        raise ValueError
    key = "attempts-" + username
    if cache.get(key, 0) >= 6:
        return error("Too many attempts. Try again in a minute.", 429)
    if action == "signup":
        email = clean(data["email"], 254).lower()
        validate_email(email)
        name = clean(data["name"], 150)
        if len(name) < 2 or len(password) < 8 or not re.search("[A-Za-z]", password) or not re.search("[0-9]", password):
            return error("Use a full name and at least 8 password characters including a letter and number.")
        with transaction.atomic():
            user = User.objects.create_user(username, email, password, first_name=name)
            Account.objects.create(user=user, email=email)
    else:
        user = auth.authenticate(request, username=username, password=password)
        if not user:
            cache.add(key, 0, 60)
            cache.incr(key)
            return error("Invalid username or password.", 401)
        cache.delete(key)
    auth.login(request, user)
    return JsonResponse({"ok": True})


@require_POST
def write(request, action):
    if request.content_type != "application/json":
        return error("Expected JSON.", 415)
    try:
        data = json.loads(request.body, parse_float=Decimal)
        if action == "logout":
            auth.logout(request)
            return JsonResponse({"ok": True})
        if action in ("signup", "login"):
            return identify(request, data, action)
        if not request.user.is_authenticated:
            return error("Session expired. Sign in again.", 401)
        return JsonResponse({"revision": update(request.user, data)})
    except Conflict:
        return error("Your account changed in another tab. Reload before saving.", 409)
    except IntegrityError:
        return error("Username or email already registered." if action == "signup"
                     else "Duplicate reference or conflicting record.", 409)
    except (ValueError, KeyError, TypeError, AttributeError, ValidationError, OverflowError):
        return error("Invalid details. Check amounts, dates and required fields.")


urlpatterns = [
    path("api/state", state),
    re_path(r"^api/(?P<action>signup|login|logout|save)$", write),
    path("", serve, {"path": "index.html", "document_root": settings.WEB}),
    re_path(r"^(?P<path>(?:index|login|signup|legacy-export|manage|view-expense|add-expense)\.html|scripts/[\w-]+\.js|styles/[\w-]+\.css|img/valley\.svg)$",
            serve, {"document_root": settings.WEB}),
]
