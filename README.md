# Vadher Parivar Directory

A private, members-only directory of the Vadher family and related families: who is who, how they are
related, where they live, what they studied and what work they do, with phone numbers for approved members.

**Family data is never stored in this repository.** The repository is public, so names, phone numbers and
birth dates live only in DynamoDB (and in a private file on the importer's computer under `data/private/`,
which git ignores). Anyone can read this code; only approved family members can read the data.

It runs entirely on AWS in Mumbai (`ap-south-1`), the same way as AstroPulse and CloudyCanvas:

| Part | AWS service | Folder |
| --- | --- | --- |
| Website (static Next.js export) | Amplify Hosting | `frontend/` (built by `amplify.yml`) |
| API (`/api/...`) | API Gateway HTTP API + one Python 3.12 Lambda | `backend/src/handlers/` |
| People, households, places, profession words | DynamoDB `DirectoryTable` | written by `backend/scripts/import_directory.py` |
| Members, login codes, sessions, rate limits, activity log | DynamoDB `AppTable` (with TTL) | |
| OTP text messages | Amazon SNS (DLT-registered sender ID and template) | |
| Infrastructure as code | AWS SAM | `backend/template.yaml` |

## What's in Phase 1

| Feature | Where |
| --- | --- |
| Mobile number + OTP login (codes hashed, expire in 10 min, 5 tries, rate-limited per number and per IP) | `/login`, `handlers/auth.py` |
| Admin login with mobile number + password (salted PBKDF2 hash, admins only, 10 wrong tries a day) | `/login`, `handlers/passwords.py` |
| Automatic approval for numbers printed in the family lists; everyone else waits for an admin | `/pending`, `/admin` |
| Search by name (Gujarati or English), village, surname, education or profession, with synonyms ("CA", "doctor", "બોરવેલ") | `/search`, `reference/professions.json` |
| Person and household pages with call and WhatsApp buttons | `/person/?id=...` |
| Map of where people live: Gujarat → India → world, dots merge into area totals, hover shows counts | `/map` |
| Activity log of searches and profile views, so misuse of numbers can be traced | `/admin` |
| Nothing is readable without an approved login: every data route checks the session on the server | `handlers/api.py` |

## Run it on your computer

Needs Python 3.12, Node 22 and Docker.

```bash
# 1. Local DynamoDB
docker run -d --name ddb -p 8000:8000 amazon/dynamodb-local

# 2. API on http://localhost:8787 (codes are printed in this terminal instead of being texted)
cd backend
python -m venv .venv && . .venv/bin/activate && pip install -r requirements-dev.txt
ADMIN_PHONES=919999900001 python dev_server.py

# 3. Load the family list (in another terminal, same venv)
AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_DEFAULT_REGION=ap-south-1 \
  python scripts/import_directory.py ../data/private/family-list-extracted.json \
  --table VadherDirectory --endpoint http://localhost:8000

# 4. Website on http://localhost:3000
cd ../frontend && cp .env.example .env.local && npm install && npm run dev
```

Log in with the dummy number **+91 99999 00001** (admin because of `ADMIN_PHONES`); the 6-digit code
appears in the API terminal.

Tests: `cd backend && python -m pytest -q && cfn-lint template.yaml` (test data is invented, never real
family members), and `cd frontend && npx tsc --noEmit && npx eslint . && npm run build`.

## Go live

Step-by-step commands are in [docs/DEPLOY.md](docs/DEPLOY.md): `sam deploy` the API and tables, load the
list, set the admin password, connect the repo to Amplify, and (after DLT approval) switch SMS codes on.

Admins (numbers in the `AdminPhones` deploy parameter) can log in with number + password, which works even
before SMS is set up. Set the password with `backend/scripts/set_admin_password.py` or on the `/admin` page.

## Data notes

- Each list is converted from the printed PDF (old Gujarati font) to Unicode, then to JSON for import.
- Map pins are in `backend/reference/places.json`. Bhupgadh and Mogri are approximate; Aniyara and Bhadui
  have no pin yet.
- Work and in-laws are printed per household, not per person, so search shows the household's work.
