from django.contrib.auth.models import User
from django.db import models


class Account(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    email = models.EmailField(unique=True)
    revision = models.PositiveBigIntegerField(default=0)
    monthly = models.PositiveBigIntegerField(default=0)


class Entry(models.Model):
    account = models.ForeignKey(Account, on_delete=models.CASCADE)
    key = models.CharField(max_length=80)
    category = models.CharField(max_length=60)
    paise = models.PositiveBigIntegerField()

    class Meta:
        abstract = True
        constraints = [
            models.UniqueConstraint(fields=["account", "key"], name="%(class)s_key"),
            models.CheckConstraint(condition=models.Q(paise__gt=0), name="%(class)s_positive"),
        ]


class Expense(Entry):
    expense = models.CharField(max_length=120)
    date = models.DateField()
    time = models.TimeField()
    method = models.CharField(max_length=30, blank=True)
    ref = models.CharField(max_length=30, null=True)
    payee = models.CharField(max_length=120, blank=True)

    class Meta(Entry.Meta):
        indexes = [models.Index(fields=["account", "-date", "-time"])]
        constraints = Entry.Meta.constraints + [
            models.UniqueConstraint(fields=["account", "ref"], name="unique_reference")
        ]


class Bill(Entry):
    name = models.CharField(max_length=60)
    day = models.PositiveSmallIntegerField()
    last_paid = models.CharField(max_length=7, blank=True)


class CategoryLimit(models.Model):
    account = models.ForeignKey(Account, on_delete=models.CASCADE)
    category = models.CharField(max_length=60)
    paise = models.PositiveBigIntegerField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["account", "category"], name="limit_category")]
