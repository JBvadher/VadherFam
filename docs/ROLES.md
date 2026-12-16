# Roles, permissions and rules

The website enforces every rule below on the server (`backend/src/handlers/admin.py` `may_change_role`,
`invites.py` `route_create`, `directory.py` `can_edit_*`). The pages only hide buttons a role can't use.
`backend/tests/test_api.py::test_roles_super_admin_admin_user` checks each rule.

## Roles

| Role (stored as) | Who | Can | Can't |
| --- | --- | --- | --- |
| Super admin (`superadmin`) | Numbers in the `AdminPhones` deploy parameter, nobody else | Everything an admin can; make or remove admins; send an admin a password reset link | Be changed, blocked or reset from the website, even by another super admin |
| Admin (`admin`) | Made by a super admin on the Admin page | Approve, block or un-approve users; edit any family and add families; send form links for new people; send a user a password reset link; read the activity log | Make admins; change, block or reset another admin or a super admin; reset their own password with a link |
| User (`member`) | Approved by an admin | See the directory, search and map; edit their own family; hide their own contact details | Open the admin pages |
| Waiting (`pending`) | Signed up, not yet approved | Nothing in the directory | See any family details |
| Blocked (`blocked`) | Blocked by an admin | Nothing | Log in |

Other rules:

- Nobody can change their own role.
- Blocking someone, moving them back to Waiting, or removing admin rights logs them out on every device at once.
- A super admin's password is reset only on the server, with `backend/scripts/set_admin_password.py`. That also
  logs the number out everywhere and clears its failed tries.
- Taking a number off `AdminPhones` and redeploying turns that super admin into an admin on their next request.
- A password reset link is tied to one number and lasts 24 hours. A form link for someone new lasts 7 days.
  Both work once, and only a hash of the link is stored.
- Refused admin actions are written to the activity log (`refused_set_role`, `refused_invite`).

## Rules for everyone (shown on the FAQ & rules page, linked at the bottom of every page)

1. Use numbers and addresses only for family and community matters: never for selling, loans, politics or
   forwarding lists.
2. Never share your password or a one-time link. A link is for the one person it was made for.
3. Admins check who a person is (a call, or a relative) before approving.
4. A password reset link goes only to the person on that row, on their own number. To invite someone new, use
   "Send a form".
5. Change details only for your own family, unless you are an admin helping someone who asked.
6. Logins, searches, views and changes are recorded.
7. Anyone can ask an admin to correct or remove their details.

## Linking logins and matrimony

- Only the super admin can link or relink an admin's login, including an admin's own.
- If a person qualifies for matrimony, or is the parent of someone who does, only the super admin can link a login
  to them (a linked parent can open that family's matrimony section).
- "This is me" works only for a login not yet tied to anyone, in its own or a new family.
