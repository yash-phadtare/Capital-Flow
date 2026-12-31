# Capital Flow

A personal expense tracker for Windows with a Django JSON API, SQLite, Waitress and a JavaScript frontend. The local server listens on 127.0.0.1 only.

## Project layout

- web/ contains the HTML, styles, scripts and artwork served by Django.
- ledger/ contains the data models, API, migrations and backend tests.
- .private/ holds the live database and Django secret. Keep it out of version control and shared archives.
- .venv/ contains local Python dependencies. Exclude it when sharing source.

## Start

Use PowerShell from Capital-Flow-main. The first four commands prepare a fresh checkout. The last command starts the app.

~~~powershell
python -m venv .venv
$python = ".\.venv\Scripts\python.exe"
& $python -m pip install -r requirements.txt
& $python manage.py migrate
& .\.venv\Scripts\python.exe manage.py serve
~~~

Open [Capital Flow](http://127.0.0.1:8000/) and sign up. Use the same hostname on future visits. Stop the server with Ctrl+C. Tested with Python 3.15. Opening the HTML files directly bypasses the API.

## Deploy on Vercel

Use the repository root and the Django framework preset. Leave the build command override off so vercel.json runs the migration script. Django exposes ledger.wsgi.application. The local Waitress and SQLite setup remains independent.

1. Connect a managed PostgreSQL database in the Vercel project. Set DATABASE_URL to the provider's PostgreSQL connection URL. Use the raw URI (postgresql://USER:PASSWORD@HOST:5432/DB?sslmode=require), never a dashboard URL or API endpoint. If your integration supplies POSTGRES_URL, remove any manually entered DATABASE_URL to use it. A nonempty DATABASE_URL takes priority to prevent migrations against the wrong database. Use separate databases for Preview and Production because the build applies migrations.
2. Set DJANGO_SECRET_KEY to a new private random value for each environment. Generate one locally with the command below and keep the same value across redeployments. Never commit it.
3. Keep Vercel system environment variables enabled. For custom domains or extra aliases set DJANGO_ALLOWED_HOSTS to a comma-separated list of hostnames without schemes or paths.
4. Redeploy. The build runs migrations on the configured database. Without both required values the site returns HTTP 503 with a setup message. Verify sign-up and login after deployment.

~~~powershell
python -c "import secrets; print(secrets.token_urlsafe(64))"
~~~

Local accounts and expenses are not uploaded. To transfer expenses, create a hosted account and restore your own backup through Manage. For a public launch, configure shared login throttling and operational backups.

## Moving from the browser version

1. Download a JSON backup from Manage in the original app. If the old browser still has a signed-in account, legacy-export.html can also export its data when opened on the same origin (scheme, host and port). Browsers may isolate individual file URLs.
2. Create a new server account. The app never imports passwords or trusts a previous browser session.
3. In Manage, choose the JSON under Restore from backup. Review the account first. Restore replaces all expenses, bills, limits and monthly budget in one transaction. Keep a separate backup before restoring. Duplicate UPI references or invalid entries reject the import.
4. Check totals and history before discarding old data. Backups contain financial information in plain text.

## Recording UPI spending

In Add Expense, select Paid through a UPI app. Paste a successful outgoing receipt or enter the details manually. Check the parsed fields and set the payment date and time before saving. The app stores the expense and optional reference. It does not read notifications, initiate payments or sync with banks. References are unique per account when supplied.

## Data and API

- Django maintains password hashes, CSRF validation, expiring sessions and user identity. Login throttling uses a process-local cache.
- GET /api/state returns the session profile, CSRF token, revision and signed-in user's records. The frontend loads the full ledger for local filtering, charts and CSV export.
- POST /api/signup, /api/login and /api/logout manage authentication. POST /api/save accepts a revision, username and changes. The server selects the account from the session. A stale revision returns HTTP 409. Reload before retrying.
- Expense and bill changes send changed records and removed keys. Marking a bill paid and creating its expense commit together. SQLite stores amounts as integer paise. Schema changes live in ledger/migrations.
- For a full backup, stop the server and back up .private/ to an encrypted destination. Windows file permissions on the original folder do not protect copied data. Never send the database, secret or passwords with the source code. Never expose the project folder through a generic file server. The default configuration is intended for local use. Public hosting requires separate deployment work including HTTPS, secure cookies, shared rate limiting and operational backups.

## Verification

~~~powershell
& .\.venv\Scripts\python.exe manage.py test ledger
& .\.venv\Scripts\python.exe -m pip install playwright==1.66.1
& .\.venv\Scripts\python.exe manage.py test browser_test
~~~

The optional browser test uses installed Microsoft Edge and a temporary test database.

## Credits

[Yash Phadtare](https://github.com/yash-phadtare) · [MIT License](LICENSE)
