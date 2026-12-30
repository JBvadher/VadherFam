# Vadher Parivar Directory

A private, members-only directory of the Vadher family and related families: who is who, how they are
related, where they live, what they studied and what work they do, with phone numbers for approved members.

**Family data is never stored in this repository.** The repository is public, so names, phone numbers and
birth dates live only in DynamoDB (and in a private file on the importer's computer under `data/private/`,
which git ignores). Anyone can read this code; only approved family members can read the data.

The data and the API run on AWS in Mumbai (`ap-south-1`); the website pages are served by GitHub Pages, like AstroPulse:

| Part | AWS service | Folder |
| --- | --- | --- |
| Website (static Next.js export, no data) | GitHub Pages: https://jbvadher.github.io/VadherFam/ | `frontend/` (built by `.github/workflows/pages.yml`) |
| API (`/api/...`) | API Gateway HTTP API + one Python 3.12 Lambda | `backend/src/handlers/` |
| People, households, places | DynamoDB `DirectoryTable` | written by `backend/scripts/import_directory.py` |
| Members, login codes, sessions, rate limits, activity log | DynamoDB `AppTable` (with TTL) | |
| OTP text messages (later, after DLT) | Amazon SNS (DLT-registered sender ID and template) | |
| Home address → map position | Amazon Location Service (Places) | `handlers/geo.py`, `scripts/geocode_households.py` |
| Infrastructure as code | AWS SAM | `backend/template.yaml` |

## What it does

| Feature | Where |
| --- | --- |
| Sign up with mobile number + password; an admin approves every new account (no OTP yet, so nobody is approved automatically) | `/login`, `handlers/passwords.py` |
| Log in with number + password: salted PBKDF2 hashes, 10 wrong tries a day per number, per-network limits, show-password, password change logs out other devices | `/login`, `/me` |
| Form links (WhatsApp): an admin sends a one-time link; the person sets a password, is approved, and fills in their details. Also used for "forgot password" | `/admin`, `/invite`, `handlers/invites.py` |
| Everyone edits their own details and their family's (personal, education, work/business, contact, address); admins edit anyone and add new families | `/edit`, `handlers/profiles.py` |
| Language switch (ગુજરાતી / English, one at a time, including dropdowns and placeholders); Rajput Nadoda Parivar branding with the arch emblem, kesari and red theme | `lib/lang.tsx`, `components/Emblem.tsx`, `globals.css` |
| Each person's own number, in-laws and privacy choices (hide contact, birth, address, work, education, in-laws, about from people outside the family); search by mobile number | `handlers/directory.py`, `handlers/profiles.py` |
| Sign-ups are matched to the directory by mobile number first, then name; an admin confirms | `directory.match_signup` |
| Suggestion box, message the admins, report a profile, 👍 on a profile; admin inbox; searchable activity log | `handlers/community.py`, `/admin` |
| Help requests: a member asks, two admins approve (never the asker or their family), members pay the family's UPI directly and record it (name can be hidden, amount never), the family confirms, spending is recorded; open record for all members. The site never holds money | `/help`, `handlers/helpreq.py` |
| Community tab: opt-in registers for blood donors, volunteers, student mentors and elders who'd like check-ins (elders seen only by volunteers and admins; listings can be paused); a board for news and condolences, events with RSVP, members' businesses, jobs and scholarships (admins approve posts); village pages; a daily birthday and anniversary list for WhatsApp. See [docs/COMMUNITY.md](docs/COMMUNITY.md) | `/community`, `handlers/registers.py`, `handlers/board.py`, `handlers/villages.py` |
| Roles: super admin (deploy setting) > admin > user; see [docs/ROLES.md](docs/ROLES.md) and the in-app FAQ & rules page | `/faq`, `handlers/admin.py` |
| Admin: approve and link to the person in the list, block, send links, activity log; the super admin also makes admins | `/admin` |
| Search by name (Gujarati or English), village, surname, education or profession ("CA", "doctor", "બોરવેલ"); profession search looks only at a person's own work, whole words only; the list of occupations is `handlers/professions.py` | `/search` |
| Map from Gujarat to the world: each home placed by its address (landmark, society, area), circles show households then people | `/map` |
| Website edits are stored apart from the imported list, so a re-import never wipes them | `DirectoryTable` EDIT rows |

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

Set a password for the dummy admin number **+91 99999 00001** with `scripts/set_admin_password.py --table VadherApp --phone 9999900001 --endpoint http://localhost:8000`, then log in with it.

Tests: `cd backend && python -m pytest -q && cfn-lint template.yaml` (test data is invented, never real
family members), and `cd frontend && npx tsc --noEmit && npx eslint . && npm run build`.

## Go live

Step-by-step commands are in [docs/DEPLOY.md](docs/DEPLOY.md): `sam deploy` the API and tables, load the
list, set the admin password, place homes on the map, publish the site on GitHub Pages, and (after DLT approval) switch SMS codes on.

Super admin numbers go in the `AdminPhones` deploy parameter; set a super admin's password with
`backend/scripts/set_admin_password.py`. The super admin makes admins on the `/admin` page. See
[docs/ROLES.md](docs/ROLES.md) and [SECURITY.md](SECURITY.md).

## Data notes

- Each list is converted from the printed PDF (old Gujarati font) to Unicode, then to JSON for import.
- Map pins are in `backend/reference/places.json`. Bhupgadh and Mogri are approximate; Aniyara and Bhadui
  have no pin yet.
- Work and in-laws are printed per household, not per person, so search shows the household's work.
