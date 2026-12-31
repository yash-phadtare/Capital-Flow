from django.test import Client, TestCase

from .models import Expense, Bill


class LedgerTests(TestCase):
    def post(self, action, data):
        return self.client.post("/api/" + action, data, content_type="application/json")

    def signup(self, username):
        result = self.post("signup", dict(username=username, name="Example User",
                           password="testSecure12", email=username + "@example.org"))
        self.assertEqual(result.status_code, 200)
        self.username = username

    def setUp(self):
        self.signup("first")
        self.item = dict(id="x", expense="Lunch", amount=10.05, date="2026-12-01",
                         time="12:30", category="Food", method="UPI", ref="abc123")

    def save(self, revision=0, **changes):
        return self.post("save", dict(username=self.username, revision=revision, changes=changes))

    def state(self):
        return self.client.get("/api/state").json()

    def test_isolation_and_sessions(self):
        change = dict(put=[self.item], remove=[])
        self.assertEqual(self.save(expenses=change).status_code, 200)
        self.assertEqual(Expense.objects.get().paise, 1005)
        self.post("logout", {})
        self.assertIsNone(self.state()["user"])
        self.assertEqual(self.save(expenses=change).status_code, 401)
        self.signup("second")
        self.assertEqual(self.state()["expenses"], [])
        self.assertEqual(self.save(expenses=change).status_code, 200)
        self.assertEqual(Expense.objects.count(), 2)
        self.post("logout", {})
        self.assertEqual(self.post("login", dict(username="FIRST", password="testSecure12")).status_code, 200)
        self.assertEqual(self.state()["user"]["username"], "first")

    def test_duplicate_and_conflict(self):
        self.save(expenses=dict(put=[self.item], remove=[]))
        duplicate = dict(self.item, id="y", ref="ABC123")
        self.assertEqual(self.save(1, expenses=dict(put=[duplicate], remove=[])).status_code, 409)
        self.assertEqual(self.save(0, cf_budgets={"monthly": 80}).status_code, 409)
        self.assertEqual(self.state()["revision"], 1)

    def test_restore_rolls_back(self):
        self.save(expenses=dict(put=[self.item], remove=[]))
        result = self.save(1, expenses=dict(put=[], replace=True),
                           cf_bills=dict(put=[dict(id="b", name="Rent", category="Home",
                                                   amount=123, day=30)], replace=True))
        self.assertEqual(result.status_code, 400)
        self.assertEqual(Expense.objects.count(), 1)
        self.assertFalse(Bill.objects.exists())

    def test_edit_delete_and_budgets(self):
        self.save(expenses=dict(put=[self.item], remove=[]))
        self.save(1, expenses=dict(put=[dict(self.item, amount=22)], remove=[]),
                  cf_budgets={"monthly": 2000}, cf_catlimits={"Food": 90})
        state = self.state()
        self.assertEqual(state["expenses"][0]["amount"], 22)
        self.assertEqual(state["cf_budgets"]["monthly"], 2000)
        self.assertEqual(state["cf_catlimits"]["Food"], 90)
        self.save(2, expenses=dict(put=[], remove=["x"]))
        self.assertEqual(self.state()["expenses"], [])

    def test_csrf_and_private_files(self):
        client = Client(enforce_csrf_checks=True)
        self.assertEqual(client.post("/api/logout", {}, content_type="application/json").status_code, 403)
        for path in ("/.secret", "/capital.sqlite3", "/settings.py", "/pay.html",
                     "/.private/.secret", "/.private/capital.sqlite3",
                     "/img/.secret", "/README.md"):
            self.assertEqual(client.get(path).status_code, 404)

    def test_invalid_amounts(self):
        for amount in (0, -1, 0.001, "NaN"):
            result = self.save(expenses=dict(put=[dict(self.item, amount=amount)], remove=[]))
            self.assertEqual(result.status_code, 400)
        self.assertEqual(self.state()["revision"], 0)
