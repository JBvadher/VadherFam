# Deploy, step by step (Mac)

Everything runs in **Mumbai (ap-south-1)**. Run these in Terminal on the computer you already use for
AstroPulse (it has the AWS CLI and SAM set up). Replace `98XXXXXXXX` with your own mobile number.

## 0. One-time tools (skip what you already have)

```bash
brew install awscli aws-sam-cli python@3.12 node
aws configure            # only if AWS isn't set up yet; region: ap-south-1
aws sts get-caller-identity   # must print your AWS account, not an error
```

## 1. Get the code

```bash
git clone https://github.com/JBvadher/VadherFam.git
cd VadherFam
git checkout main && git pull    # after the pull request is merged
```

## 2. Deploy the API and database

Until DLT is approved, `SmsDryRun=true` keeps SMS switched off (no cost, no failed texts). Everyone signs up and
logs in with number + password meanwhile, and an admin approves each new account.

```bash
cd backend
sam build
sam deploy --parameter-overrides \
  AllowedOrigin='*' \
  AdminPhones='9198XXXXXXXX' \
  SmsDryRun=true
# type "y" when it asks to deploy the changeset (takes 2-4 minutes)
```

`AdminPhones` lists the **super admins** (comma-separated, with country code). Only these numbers can make
admins, and nobody can demote or reset them from the website. Keep the list short. See [ROLES.md](ROLES.md).

Read the outputs into variables for the next steps:

```bash
out() { aws cloudformation describe-stacks --stack-name vadher-parivar --region ap-south-1 \
  --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
API_URL=$(out ApiUrl); DIR_TABLE=$(out DirectoryTableName); APP_TABLE=$(out AppTableName)
echo "$API_URL  $DIR_TABLE  $APP_TABLE"
```

## 3. Load the family list and set your admin password

Put `family-list-extracted.json` in `data/private/` (git ignores that folder; never commit it).

```bash
python3.12 -m venv .venv && source .venv/bin/activate && pip install boto3
python scripts/import_directory.py ../data/private/family-list-extracted.json --table "$DIR_TABLE"
python scripts/set_admin_password.py --table "$APP_TABLE" --phone 98XXXXXXXX   # asks for the password twice
```

Quick check (should print a JSON error asking you to log in, which means the API is up):

```bash
curl -s "$API_URL/api/overview"; echo
```

## 4. Map positions for every home

Looks up each family's address with Amazon Location Service (a few paise per address) and stores the position
in DynamoDB. Run again after importing a new list. New addresses typed on the website are looked up automatically.

```bash
APP_TABLE="$APP_TABLE" python scripts/geocode_households.py --table "$DIR_TABLE"
```

### Adding another list later

`--new-only` adds families next to what is there and never changes or removes a live row. Check first, then apply:

```bash
python scripts/import_directory.py ../data/private/<new-list>.json --table "$DIR_TABLE" --new-only
python scripts/import_directory.py ../data/private/<new-list>.json --table "$DIR_TABLE" --app-table "$APP_TABLE" --new-only --apply
APP_TABLE="$APP_TABLE" python scripts/geocode_households.py --table "$DIR_TABLE"    # only looks up families without a position
```

## 5. Website on GitHub Pages (https://jbvadher.github.io/VadherFam/)

The workflow `.github/workflows/pages.yml` builds and publishes the site on every push to `main`. One-time setup:

1. GitHub → repository **Settings → Pages** → Source: **GitHub Actions**.
2. **Settings → Secrets and variables → Actions → Variables** → New variable `API_URL` = the `ApiUrl` from step 2.
3. Let the API accept the site (and keep the old address working while you switch):

```bash
cd backend
sam deploy --parameter-overrides AllowedOrigin='https://jbvadher.github.io' AdminPhones='9198XXXXXXXX' SmsDryRun=true
```

## 6. Turn on SMS codes for everyone (after DLT)

1. **DLT (TRAI rule for every business SMS in India).** Register as a *Principal Entity* on one DLT portal,
   e.g. Jio TrueConnect (https://trueconnect.jio.com) or Vodafone Idea Vilpower (https://www.vilpower.in).
   Needs PAN, Aadhaar, address proof (GST and company papers if registering a company), about ₹5,900 a year,
   usually 1-2 weeks in total. Then on the same portal:
   - add a **Header** (sender ID, 6 letters), e.g. `VADHER`, category *Transactional / Service Implicit*;
   - add a **Content template** of type *Service Implicit*:
     `{#var#} is your Vadher Parivar login code. It expires in 10 minutes.`
   - link the telemarketer chain the AWS registration form asks for.
2. **AWS sender ID.** AWS End User Messaging SMS console (Mumbai) → **Registrations → Create registration**
   → India sender ID; enter the header, the Principal Entity ID and the chain IDs. Also ask AWS to move the
   account out of the SMS sandbox and raise the monthly SMS spend limit (default USD 1).
3. Redeploy with SMS on:

```bash
sam deploy --parameter-overrides \
  AllowedOrigin='https://jbvadher.github.io' AdminPhones='9198XXXXXXXX' \
  SmsSenderId=VADHER DltEntityId=<PEID> DltTemplateId=<template ID> SmsDryRun=false
```

The `SmsTemplate` parameter must match the DLT template word for word (the default already does).

## Upgrading to per-person in-laws (once, after deploying the December 2026 round 3)

In-laws used to be saved once per family. After deploying, move any in-laws typed on the website to the person
who typed them (dry run first, then `--apply`):

```bash
cd backend
python scripts/move_inlaws_to_people.py --directory "$DIRECTORY_TABLE" --app "$APP_TABLE"
python scripts/move_inlaws_to_people.py --directory "$DIRECTORY_TABLE" --app "$APP_TABLE" --apply
```
