# Vadher Parivar Directory

A private, members-only directory of the Vadher family and related families: who is who, how they are
related, where they live, what they studied and what work they do, with phone numbers for approved members.

**Family data is never stored in this repository.** The repository is public, so names, phone numbers and
birth dates live only in the database (and in a private file on the importer's computer under
`data/private/`, which git ignores). Anyone can read this code; only approved family members can read the data.

## What's in Phase 1

| Feature | Where |
| --- | --- |
| Mobile number + OTP login | `/login` (Supabase phone auth) |
| Automatic approval for numbers printed in the family lists; everyone else waits for an admin | `handle_new_user()` trigger, `/pending`, `/admin` |
| Search by name (Gujarati or English), village, surname, education or profession, with synonyms ("CA", "doctor", "બોરવેલ") | `/search`, `profession_terms` table |
| Person and household pages with call and WhatsApp buttons | `/person/[id]` |
| Map of where people live: Gujarat → India → world, dots merge into area totals, hover shows counts | `/map` |
| Activity log of searches and profile views, so misuse of numbers can be traced | `audit_log`, `/admin` |
| Row-level security: nothing is readable without an approved login | `supabase/migrations` |

## Run it on your computer

Needs Node 20+, Docker, and the Supabase CLI (`npx supabase`).

```bash
npm install
cp .env.example .env.local          # then paste the local keys printed by the next command
npx supabase start                  # local database with the schema from supabase/migrations
npx tsx scripts/import.ts data/private/family-list-extracted.json
npm run dev                         # http://localhost:3000
```

Local login: use the test number **+91 99999 00001** with OTP **123456** (set in `supabase/config.jsonc`;
it is a dummy number, not a real person's). Then make yourself admin:

```bash
docker exec supabase_db_vadherfam psql -U postgres -c "select public.make_admin_by_phone('919999900001')"
```

## Go live

1. **Supabase**: create a project in the **Mumbai (ap-south-1)** region. Run `npx supabase link` and
   `npx supabase db push` to create the tables.
2. **SMS**: register on DLT and create an OTP template in MSG91. Deploy the hook with
   `npx supabase functions deploy send-sms --no-verify-jwt`, set its secrets
   (`SEND_SMS_HOOK_SECRET`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`), and enable
   *Authentication → Hooks → Send SMS* pointing at that function. Turn on the Phone provider.
3. **Data**: put the family list JSON in `data/private/` and run `scripts/import.ts` with the live
   project's URL and service-role key in `.env.local`. Never commit that key or the file.
4. **First admin**: log in once with your number, then in the Supabase SQL editor run
   `select public.make_admin_by_phone('91XXXXXXXXXX');`.
5. **Hosting**: import the repo in Vercel and set `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

## Data notes

- Each list is converted from the printed PDF (old Gujarati font) to Unicode, then to JSON for import.
- Pins marked *approximate* (Bhupgadh, Mogri) should be corrected by an admin in the `places` table.
- Work and in-laws are printed per household, not per person, so search shows the household's work.
