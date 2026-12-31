from django.test import LiveServerTestCase
from playwright.sync_api import sync_playwright


class BrowserFlow(LiveServerTestCase):
    def test_receipt(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="msedge", headless=True)
            page = browser.new_page()
            page.set_default_timeout(5500)
            errors = []
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(self.live_server_url) else route.abort())

            def visit(path):
                page.goto(self.live_server_url + "/" + path + ".html")
                page.wait_for_function("!document.body.inert")

            try:
                visit("signup")
                for field, value in dict(name="Demo User", email="demo@example.org", username="demo",
                                         password="Testing123", confirmPassword="Testing123").items():
                    page.fill("#" + field, value)
                page.click("button[type=submit]")
                page.wait_for_url("**/index.html")
                page.locator("#start .btn-primary").wait_for()
                page.locator("#edit-budget").click()
                page.fill("#budget-input", "24000")
                page.click("#save-budget")
                page.locator("#budget-editor").wait_for(state="hidden")
                self.assertIn("24,000", page.inner_text("#stat-budget"))
                self.assertTrue(page.locator(".budget-panel img").evaluate("el => el.naturalWidth > 0"))
                page.locator("#start .btn-primary").click()
                page.wait_for_url("**/add-expense.html")
                page.check("#upi")
                page.fill("#receipt", "Paid \u20b91,250.50 to Cafe\nUPI Ref: 123456789012")
                page.select_option("#category", index=1)
                self.assertEqual(page.inner_text("#preview-name"), "Cafe")
                self.assertIn("1,250.50", page.inner_text("#preview-amount"))
                page.click("button[type=submit]")
                page.wait_for_url("**/view-expense.html")
                page.get_by_text("Cafe", exact=False).first.wait_for()
                visit("manage")
                page.click('a[href="#categories"]')
                page.locator("#limit-form").wait_for()
                page.click('a[href="#backups"]')
                page.locator("#backup").wait_for()
                page.click('a[href="#monthly"]')
                page.fill("#bname", "Electricity")
                page.fill("#bday", "12")
                page.fill("#bamount", "150")
                page.click("#bill-form button")
                page.click('[data-act="paid"]')
                page.click(".js-confirm")
                page.get_by_text("Paid this month", exact=False).wait_for()
                visit("view-expense")
                page.get_by_text("Electricity", exact=False).first.wait_for()
                page.set_viewport_size({"width": 390, "height": 844})
                page.set_viewport_size({"width": 320, "height": 480})
                page.locator(".action-btn.edit").first.click()
                page.locator(".edit-form .js-close").scroll_into_view_if_needed()
                self.assertLessEqual(page.locator(".modal-box").bounding_box()["height"], 480)
                page.locator(".edit-form .js-close").click()
                page.set_viewport_size({"width": 390, "height": 844})
                page.select_option("#scope", "upi")
                self.assertEqual(page.locator("tr[data-id]").count(), 1)
                page.fill("#search", "123456789012")
                self.assertEqual(page.locator("tr[data-id]").count(), 1)
                page.click("#clear-filters")
                self.assertEqual(page.locator("tr[data-id]").count(), 2)
                page.click('.main-nav a[href="index.html"]')
                page.click('[data-view="categories"]')
                page.select_option("#period", "month")
                self.assertIn("1,400.50", page.inner_text("#donut-total"))
                for key, columns in (("week", 7), ("six", 6)):
                    page.select_option("#range", key)
                    self.assertEqual(page.locator(".plot button").count(), columns)
                    self.assertIn("1,400.50", page.inner_text("#stat-month"))
                page.locator(".dashboard-greeting .btn-outline").click()
                page.locator("#receipt").wait_for()
                self.assertTrue(page.is_checked("#upi"))
                self.assertFalse(errors, errors)
            finally:
                if errors:
                    print(errors)
                browser.close()
