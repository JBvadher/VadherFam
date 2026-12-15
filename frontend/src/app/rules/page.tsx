"use client";

import { ROLE_LABEL } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { Card, Heading, Spinner, Title } from "@/components/ui";

const ROLES: [keyof typeof ROLE_LABEL, string, string[], string[]][] = [
  [
    "superadmin",
    "The directory's owner. Set in the server settings, never from the website.",
    ["Everything an admin can do", "Make or remove admins", "Reset an admin's password"],
    ["Can't be changed, blocked or reset from the website by anyone"],
  ],
  [
    "admin",
    "Trusted helpers chosen by the super admin.",
    ["Approve or block people who sign up", "Edit any family's details and add new families", "Send form links to new people", "Send a password reset link to a user"],
    ["Make admins, or change another admin or the super admin", "Reset an admin's or their own password with a link"],
  ],
  [
    "member",
    "Family members approved by an admin.",
    ["See the directory, search and the map", "Edit their own family's details", "Hide their own phone and address from others"],
    ["See the admin pages or anyone's activity"],
  ],
  ["pending", "Signed up, waiting for an admin to check who they are.", [], ["See any family details"]],
  ["blocked", "Removed by an admin.", [], ["Log in"]],
];

const CONDUCT = [
  "Use the numbers and addresses here only for family and community matters. Never for selling, loans, politics or forwarding lists.",
  "Never share your password or a one-time link with anyone. A link is for the one person it was made for.",
  "Admins: before approving, call the person or check with a relative that they are who they say.",
  "Admins: a password reset link is only for the person on that row, sent to their own number. To invite someone new, use “Send a form”.",
  "Change details only for your own family, unless you are an admin helping someone who asked.",
  "Every login, search, view and change is recorded, so misuse can be traced.",
  "To have your details corrected or removed, ask any admin.",
];

export default function RulesPage() {
  const { ok } = useRequireMember();
  if (!ok) return <Spinner />;
  return (
    <div className="space-y-5">
      <Title gu="નિયમો" en="Roles and rules" sub="Who can do what in the Vadher Parivar directory, and what we expect of everyone." />
      <div className="grid gap-4 md:grid-cols-2">
        {ROLES.map(([role, who, can, cannot]) => (
          <Card key={role}>
            <Heading>{ROLE_LABEL[role]}</Heading>
            <p className="mb-2 text-sm text-muted">{who}</p>
            {can.length > 0 && (
              <ul className="mb-2 space-y-1 text-sm">
                {can.map((c) => (
                  <li key={c}>✓ {c}</li>
                ))}
              </ul>
            )}
            <ul className="space-y-1 text-sm text-maroon-700">
              {cannot.map((c) => (
                <li key={c}>✗ {c}</li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <Card>
        <Heading>Rules for everyone</Heading>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          {CONDUCT.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
