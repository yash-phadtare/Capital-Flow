import re
from datetime import date, time
from decimal import Decimal
from uuid import uuid4

from django.db import transaction

from .models import Account, Expense, Bill, CategoryLimit


class Conflict(Exception):
    pass


def clean(value, limit=60, optional=False):
    if not isinstance(value, str) or len(value) > limit or (not optional and not value.strip()):
        raise ValueError
    return value.strip()


def money(value, allow_zero=False):
    if not re.fullmatch(r"\d{1,11}(\.\d{1,2})?", str(value)):
        raise ValueError
    amount = int(Decimal(str(value)) * 100)
    if not amount and not allow_zero:
        raise ValueError
    return amount


def snapshot(account):
    def base(row):
        return dict(id=row.key, category=row.category, amount=row.paise / 100)

    return {
        "revision": account.revision,
        "expenses": [dict(**base(e), expense=e.expense, date=e.date.isoformat(),
                          time=e.time.strftime("%H:%M"), method=e.method,
                          ref=e.ref or "", payee=e.payee)
                     for e in account.expense_set.order_by("-date", "-time", "-pk")],
        "cf_bills": [dict(**base(b), name=b.name, day=b.day, lastPaid=b.last_paid)
                     for b in account.bill_set.all()],
        "cf_catlimits": {c.category: c.paise / 100 for c in account.categorylimit_set.all()},
        "cf_budgets": {"monthly": account.monthly / 100},
    }


def entry(account, data, model):
    key = clean(data.get("id") or str(uuid4()), 80)
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", key):
        raise ValueError
    row = model(account=account, key=key, category=clean(data["category"]),
                paise=money(data["amount"]))
    if model is Bill:
        row.name = clean(data["name"])
        row.day = data["day"]
        row.last_paid = clean(data.get("lastPaid") or "", 7, True)
        if type(row.day) is not int or not 1 <= row.day <= 28:
            raise ValueError
        if row.last_paid:
            date.fromisoformat(row.last_paid + "-01")
    else:
        row.expense = clean(data["expense"], 120)
        row.date = date.fromisoformat(data["date"])
        row.time = time.fromisoformat(data["time"])
        if row.time.tzinfo or row.time.second or row.time.microsecond:
            raise ValueError
        row.method = clean(data.get("method", ""), 30, True)
        row.ref = clean(data.get("ref") or "", 30, True).upper() or None
        row.payee = clean(data.get("payee", ""), 120, True)
    return row


@transaction.atomic
def update(user, payload):
    account = Account.objects.select_for_update().get(user=user)
    if payload["revision"] != account.revision or payload["username"] != user.username:
        raise Conflict
    changes = payload["changes"]
    if not changes or set(changes) - {"expenses", "cf_bills", "cf_budgets", "cf_catlimits"}:
        raise ValueError
    for key, model in [("expenses", Expense), ("cf_bills", Bill)]:
        if key not in changes:
            continue
        delta = changes[key]
        if not isinstance(delta["put"], list) or not isinstance(delta.get("remove", []), list):
            raise ValueError
        rows = [entry(account, item, model) for item in delta["put"]]
        if len({row.key for row in rows}) != len(rows):
            raise ValueError
        query = model.objects.filter(account=account)
        if delta.get("replace"):
            query.delete()
        else:
            query.filter(key__in=delta["remove"]).delete()
        model.objects.bulk_create(rows, update_conflicts=True, unique_fields=["account", "key"],
                                  update_fields=[f.name for f in model._meta.fields
                                                 if f.name not in ("id", "account", "key")])
    if "cf_catlimits" in changes:
        account.categorylimit_set.all().delete()
        CategoryLimit.objects.bulk_create([
            CategoryLimit(account=account, category=clean(k), paise=money(v))
            for k, v in changes["cf_catlimits"].items()
        ])
    if "cf_budgets" in changes:
        account.monthly = money(changes["cf_budgets"]["monthly"], True)
    account.revision += 1
    account.save(update_fields=["monthly", "revision"])
    return account.revision
