# Capital Flow

Track everyday spending in Indian rupees, see what’s left in your monthly budget, and keep recurring bills in one place. You can start locally with Python and SQLite. No cloud account or JavaScript build step is required.

[Quick start](#quick-start) · [Try a UPI receipt](#try-a-upi-receipt) · [Backups](#backups-and-restore) · [Architecture](#architecture) · [Deployment](#deploy-on-vercel) · [Tests](#run-the-tests)

## Quick start

Use **Python 3.13** to match [the project runtime](.python-version). If you already have the source, open the folder containing `manage.py` and skip the clone step.

~~~sh
git clone https://github.com/yash-phadtare/Capital-Flow.git
cd Capital-Flow
~~~

### Windows PowerShell

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py serve
~~~

<details>
<summary>macOS and Linux</summary>

~~~sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python manage.py migrate
.venv/bin/python manage.py serve
~~~

</details>

Open [Capital Flow](http://127.0.0.1:8000/) and choose **Sign up**. The first migration creates the local database. Leave the terminal open while you use the app.

Press **Ctrl+C** to stop the server. Next time, run just the last command from the same folder. After pulling changes that include migrations, run the migration command again before starting the server.

## Try a UPI receipt

Select **Paste UPI receipt** on the overview and paste this fictional example.

~~~text
Paid ₹250 to Corner Cafe
UPI Ref: 123456789012
~~~

1. Check that the name, amount, and reference match the receipt.
2. Choose **Food & Dining**. Set the actual payment date and time, which default to now.
3. Select **Save expense**, then open **Expenses → UPI only** to find the entry.

On a new account with a ₹5,000 budget, this purchase leaves ₹4,750 for the month if you use today’s date. Try saving the same reference again to see duplicate protection in action.

Capital Flow parses pasted text in your browser. It saves the expense fields and optional reference, without storing the original receipt text. It cannot initiate payments, read notifications, or verify a payment with your bank. If a receipt format is unfamiliar, enter the details manually.

## Everyday tasks

| Goal | Where to go |
| --- | --- |
| Compare spending across periods | **Overview → Spending** offers this month, the last 7 days, and the last 6 months. |
| Set a monthly target | **Overview → Monthly budget** shows the amount remaining or over budget. |
| Find a transaction | **Expenses** supports name, category, and UPI reference searches. Combine them with filters and sorting. |
| Record a recurring bill | **Manage → Bills → Mark paid** records an expense and updates the bill for the month together. |
| Track one category | **Manage → Limits** compares spending with your target. Enter zero to remove a limit. |

## Backups and restore

Choose the format that fits the job.

| Format | What it includes | Best use |
| --- | --- | --- |
| **Expenses → Export CSV** | All transactions matching your filters, across every page | Spreadsheet analysis |
| **Manage → Backups → Download backup** | Expenses, bills, category limits, and monthly budget for the signed-in account | Moving or restoring a ledger |

> [!WARNING]
> **Restore replaces the current account’s ledger.** Download a fresh JSON backup first. Confirm the destination account, choose **Manage → Backups → Restore from backup**, and check your totals afterward. Backup files contain financial information in plain text.

<details>
<summary>Moving from the browser-only version or another installation</summary>

Export JSON from the original app. If you still have a signed-in browser-only account, open [legacy-export.html](web/legacy-export.html) through the original site using the same browser profile, scheme, hostname, and port. Opening the file from a different location may prevent access to the old data.

Create an account on the destination server and restore the JSON there. Passwords and sessions stay on the original installation. Keep the original data until you’ve verified the transfer.

</details>

For a full local backup, stop the server and copy `.private/` to encrypted storage. Keep the database and Django secret together. Exclude `.private/`, `.venv/`, and personal exports when sharing the project.

## Architecture

The browser loads the signed-in account’s ledger once per page. JavaScript handles filtering, pagination, charts, and CSV export locally. Django validates writes and commits related changes together.

| Layer | Implementation | Start reading here |
| --- | --- | --- |
| Interface | HTML, CSS, and JavaScript | [Pages](web/) · [Shared styles](web/styles/modern.css) |
| Browser data access | Fetch requests, CSRF headers, and a per-page cache | [api.js](web/scripts/api.js) |
| Authentication and routing | Django sessions and JSON endpoints | [urls.py](ledger/urls.py) |
| Persistence | SQLite locally, PostgreSQL on Vercel | [Models](ledger/models.py) · [Write logic](ledger/services.py) |
| Runtime | Waitress locally, WSGI on Vercel | [manage.py](manage.py) · [wsgi.py](ledger/wsgi.py) |

### How a save works

1. `GET /api/state` returns a CSRF token and the current user. Signed-in responses include the ledger and its revision number.
2. The browser sends JSON to `POST /api/save` with the username, expected revision, and changes. The session identifies the account.
3. Django checks the revision inside a transaction, validates the changes, and stores money as integer paise. For example, ₹250.50 becomes `25050`. Each supplied UPI reference must be unique within the account.
4. A successful save increments the revision. The browser updates its cache after the server confirms the write.

<details>
<summary>API example and conflict handling</summary>

Use `POST /api/signup`, `POST /api/login`, and `POST /api/logout` for session management. Send JSON with the session cookies and the current `X-CSRFToken` header. Refresh state after signing in.

Example request body for `POST /api/save` using a fictional account at revision 7.

~~~json
{
  "username": "demo",
  "revision": 7,
  "changes": {
    "expenses": {
      "put": [
        {
          "id": "cafe-001",
          "expense": "Corner Cafe",
          "category": "Food & Dining",
          "amount": 250,
          "date": "2026-12-31",
          "time": "13:15",
          "method": "UPI",
          "ref": "123456789012"
        }
      ],
      "remove": []
    }
  }
}
~~~

A successful response contains `{"revision": 8}`. If another tab saved first, the server returns HTTP 409. Reload the latest state and review your changes before retrying. A duplicate reference can also return 409, so check the error message before resubmitting.

</details>

## Deploy on Vercel

Use the repository root and the **Django** framework preset. Leave the build command override off. [vercel.json](vercel.json) runs [vercel_build.py](vercel_build.py), which applies database migrations when the required settings are present.

> [!IMPORTANT]
> Use separate PostgreSQL databases or branches for **Preview** and **Production**. Each configured build applies migrations to its assigned database. Deploying the code leaves local SQLite records on your computer.

Set these values in your Vercel project’s **Settings → Environment Variables**.

| Variable | What to enter |
| --- | --- |
| `DATABASE_URL` | A hosted PostgreSQL connection URI beginning with `postgresql://` or `postgres://`. A dashboard link or local database address will not work. |
| `POSTGRES_URL` | Alternative supplied by some integrations. Remove an incorrect `DATABASE_URL` first because it takes priority. |
| `DJANGO_SECRET_KEY` | A private, random value. Generate a different key per environment and keep it stable across deployments. |
| `DJANGO_ALLOWED_HOSTS` | Optional comma-separated custom hostnames without schemes or paths. Keep Vercel system environment variables enabled for automatic hostname detection. |

Generate a secret locally and copy it directly into the environment settings.

~~~sh
python -c "import secrets; print(secrets.token_urlsafe(64))"
~~~

Redeploy after changing variables. Verify sign-up, login, and persistence by adding an expense and reloading the page. Before opening registration to the public, configure shared login throttling and database backups. The built-in attempt counter uses a process-local cache.

## Run the tests

From the project root, run the backend tests with the virtual environment’s Python.

~~~powershell
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py test ledger
~~~

The optional [browser test](browser_test.py) uses Playwright, installed Microsoft Edge, and a temporary test database. It exercises sign-up, budgeting, receipt entry, bills, and mobile layouts.

~~~powershell
.\.venv\Scripts\python.exe -m pip install playwright==1.66.1
.\.venv\Scripts\python.exe manage.py test browser_test
~~~

On macOS or Linux, use `.venv/bin/python` in place of `.\.venv\Scripts\python.exe`.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The page opens but cannot load data | Start the server and use [the local website](http://127.0.0.1:8000/). Opening HTML directly bypasses Django. |
| A database table is missing | Run `manage.py migrate` with the virtual environment’s Python. For Vercel, inspect the build’s migration output. |
| Vercel returns “Capital Flow setup incomplete” | Check the database URI and `DJANGO_SECRET_KEY` in the environment you deployed, then redeploy. |
| The build rejects a database URL | Copy the provider’s PostgreSQL URI. Check the host, port, and URL encoding. See [the parser](ledger/deployment.py) for accepted formats. |
| Local startup reports a missing secret | Restore the matching `.private/.secret` from your protected backup before restarting. |

## Credits

Created by [Yash Phadtare](https://github.com/yash-phadtare) · [MIT License](LICENSE)
