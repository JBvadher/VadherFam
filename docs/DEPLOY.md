# Deploy to AWS, step by step (Mac)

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

Until DLT is approved, `SmsDryRun=true` keeps SMS switched off (no cost, no failed texts). Admins log in with
number + password meanwhile.

```bash
cd backend
sam build
sam deploy --parameter-overrides \
  AllowedOrigin='*' \
  AdminPhones='9198XXXXXXXX' \
  SmsDryRun=true
# type "y" when it asks to deploy the changeset (takes 2-4 minutes)
```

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

## 4. Website on AWS Amplify (console, about 5 minutes)

1. Open https://console.aws.amazon.com/amplify/ and switch the region (top right) to **Asia Pacific (Mumbai)**.
2. **Create new app** → **GitHub** → **Next**. Allow AWS Amplify to access GitHub and pick the
   **JBvadher/VadherFam** repository, branch **main**.
3. Tick **My app is a monorepo** and type `frontend` as the root directory. Amplify finds `amplify.yml`.
4. Open **Advanced settings** → **Environment variables** → add
   `NEXT_PUBLIC_API_URL` = the `ApiUrl` value printed in step 2 (no slash at the end).
5. **Next** → **Save and deploy**. When it finishes (3-5 min) you get an address like
   `https://main.d1abc234xyz.amplifyapp.com`. Open it, choose **Admin? Log in with password**.
6. Lock the API to that address (replace with yours) and redeploy:

```bash
cd backend
sam deploy --parameter-overrides \
  AllowedOrigin='https://main.d1abc234xyz.amplifyapp.com' \
  AdminPhones='9198XXXXXXXX' \
  SmsDryRun=true
```

If pages like `/login/` show "404" on Amplify, set the app to static hosting and redeploy:
`aws amplify update-app --app-id <App ID from the console> --platform WEB --region ap-south-1`.

Own domain later: Amplify → **Hosting → Custom domains** → add the domain, then use it as `AllowedOrigin`.

## 5. Turn on SMS codes for everyone (after DLT)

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
  AllowedOrigin='https://main.d1abc234xyz.amplifyapp.com' AdminPhones='9198XXXXXXXX' \
  SmsSenderId=VADHER DltEntityId=<PEID> DltTemplateId=<template ID> SmsDryRun=false
```

The `SmsTemplate` parameter must match the DLT template word for word (the default already does).
