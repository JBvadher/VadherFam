"""Set (or reset) the super admin's password. This is the only way to reset a super admin: the website
refuses password links for super admin numbers. It also logs that number out everywhere and clears its
failed tries.

    cd backend
    python scripts/set_admin_password.py --table <AppTableName> --phone 98xxxxxxxx

The number must be on the AdminPhones list of the deployed stack (or be an admin already). The password is
typed at a hidden prompt and stored only as a salted hash in DynamoDB. Add --endpoint http://localhost:8000
for a local DynamoDB.
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--table", required=True, help="AppTableName output of the stack")
    ap.add_argument("--phone", required=True, help="admin mobile number, e.g. 98xxxxxxxx or +9198xxxxxxxx")
    ap.add_argument("--endpoint", default=os.environ.get("DYNAMODB_ENDPOINT"))
    ap.add_argument("--region", default=os.environ.get("AWS_REGION", "ap-south-1"))
    args = ap.parse_args()

    os.environ["APP_TABLE"] = args.table
    os.environ["AWS_DEFAULT_REGION"] = args.region
    if args.endpoint:
        os.environ["DYNAMODB_ENDPOINT"] = args.endpoint
    from handlers import auth, common, passwords

    phone = common.phone_digits(args.phone)
    if not phone:
        sys.exit("That is not a valid mobile number.")
    pw = getpass.getpass("New password (min 10 characters): ")
    problem = passwords.password_problem(pw)
    if problem:
        sys.exit(problem)
    if getpass.getpass("Type it again: ") != pw:
        sys.exit("The two passwords do not match.")
    passwords.save_password(phone, pw)
    passwords.clear_fails(phone)
    m = auth.get_member(phone)
    if m:
        passwords.bump_session_version(m)
    common.audit(phone, "admin_password_reset", phone, by="set_admin_password.py")
    print(f"Password saved for {common.masked(phone)}; other devices are logged out. "
          "It works only while this number is an admin.")


if __name__ == "__main__":
    main()
