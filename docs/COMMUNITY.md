# Community features

Everything here is for approved members only, and nothing is shown about a person unless they or their
family chose to add it.

## Registers (`/registers?kind=…`, `handlers/registers.py`)

| Register | Who can add | Who can see |
| --- | --- | --- |
| Blood donors (group, city, last donation) | the person, their family, or an admin | all members |
| Volunteers (how they can help, city); every admin is listed automatically | same | all members |
| Student mentors (subjects or careers) | same | all members |
| Elders who would like a call or visit | same | admins and active volunteers; a family sees its own listing |

- A listing shows the number given in the listing, not the directory's number.
- "Show on the list" can be unticked to pause a listing; it is then seen only by the family.
- A new volunteer waits for an admin (Admin → Requests). Only approved, active volunteers and admins see elders, and can note a check-in (date, who, a short note). Editing a listing keeps the approval.

## Board (`/board?kind=…`, `handlers/board.py`)

News (condolence, wedding, birth, achievement), events, jobs and internships, scholarships.

- A member's post waits until an admin approves it; an admin's own post shows at once.
- An admin who doesn't approve must give a reason, which the member sees.
- The poster or an admin can take a post down. Rows are kept for the record, not deleted.
- Events take RSVPs (coming / maybe / can't come, with the number of people).
- Links must be `https://`. Jobs need a number, a link or "how to apply".
- 10 posts per member per day.

## Villages (`/villages`, `handlers/villages.py`)

Families grouped by native village (વતન), linked to each head of family. Admins write the temple, history
and notes.

## Birthdays (`/birthdays`)

Every member sees the day's birthdays and wedding anniversaries, with a WhatsApp button to the person when
they show their number. People who hid their birth details are left out.

## Greetings for groups (`/admin` → Greetings)

Birthdays and wedding anniversaries for a day (default today in India), from dates families entered on
profiles, with a message ready to share on WhatsApp. People who hid their birth details are left out. The
printed lists only give birth years, so the list fills up as families add dates.

## Businesses (`/business`, `handlers/business.py`)

- A listing is linked to the people who run it (their own family only; admins anyone) and shows on their profiles.
- A member's new listing waits for an admin. A change to a live listing waits too, and the earlier version stays
  live until it is approved. An admin's own save shows at once. Pausing or taking down needs no approval.
- Photos: up to 6, made small in the browser (which also drops location data), stored in `AppTable`, served only
  to approved members. Photos no listing uses are deleted after a day.
- Members can recommend a business (positive only, name shown), but not their own family's.
- Admin → Businesses suggests work lines from the printed list that look like a business. An admin checks with the
  family and adds it; only then do members see it.
- The kinds of work come from `handlers/professions.py`, the same list as the search by work and the profile form.

## Help requests

Help lives inside the Community tab. How money reaches a family is not decided yet, so UPI IDs are not asked
for or shown (`HELP_SHOW_UPI=false`); gifts are still recorded and confirmed by the family.

## Not in this round

Matrimony is left out for now and will be revisited.

## Mentoring requests

Students (or their family) can search anyone in the directory and send a mentoring request saying what they need
help with. Only the person asked can answer, once they have a login. Accepting is a promise ("I will guide this
student with care, keep our talks respectful and private, and tell their family or an admin if anything worries
me"); after that both sides see each other's number, either side notes each talk, and either side closes it with a
note. Declining needs a kind note. Admins see every open mentoring pair.

## Matrimony

See [MATRIMONY.md](MATRIMONY.md).
