# Security

## Reporting a problem

Please don't open a public issue for a security problem. Tell the super admin directly.

## How the site protects family data

- **No family data in this repository.** The repository is public. Names, numbers and addresses live only in
  DynamoDB and in the git-ignored `data/private/` folder. Test data is invented.
- **Every page of the directory needs an approved login.** New sign-ups wait for an admin. Roles and what each
  may do are in [docs/ROLES.md](docs/ROLES.md); the server enforces them, not the pages.
- **Passwords** are stored as PBKDF2-SHA256 hashes (310,000 rounds, random salt). They need at least
  8 characters, can't be a common password or the mobile number, and wrong tries are limited per number and
  per network.
- **Sessions** are random tokens; only their hash is stored. They expire after 30 days. Changing a password,
  being blocked or losing admin rights ends every other session.
- **One-time links** store only a hash, work once, and expire (24 hours for a password reset, 7 days for a new
  person). Nobody can make one for their own account or a super admin's.
- **Activity log**: logins, searches, profile views, edits and refused admin actions are recorded.
- **Contact details** can be hidden by the person; birth dates are shown only to people who may edit them.
- **Transport**: HTTPS only; the API answers only the site's own origins (CORS); the site sends a strict
  Content Security Policy.
- **Secrets**: no keys or tokens in git. The super admin numbers are a deploy parameter.
