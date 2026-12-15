"use client";

import { ROLE_LABEL } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { Card, Heading, Spinner, Title } from "@/components/ui";
import { bi } from "@/lib/lang";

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

const FAQ: [string, string][] = [
  ["મારા પરિવારની વિગતો કેવી રીતે બદલું? · How do I change my family's details?", "Open your profile (My profile), then press Edit on yourself or on anyone in your family. If your login isn't linked to your family yet, message the admins from the bottom of any page."],
  ["કોઈ વિગત છુપાવવી હોય તો? · Can I hide some details?", "Yes. When editing any member of your family, tick the boxes under Privacy. Hidden details are seen only by your family and the admins, and they don't show up in searches."],
  ["પાસવર્ડ ભૂલી ગયા? · I forgot my password", "Ask an admin for a password reset link. It works once, for 24 hours, only for your number. Never forward it."],
  ["નવો પરિવાર કે સભ્ય ઉમેરવો છે · How do I add a family or a member?", "Add members to your own family from your family's page (Add family member). An admin can add a new family, or send a form link to someone so they fill it in themselves."],
  ["ભાષા કેવી રીતે બદલું? · How do I change the language?", "Use the small ગુ / EN switch at the top. ગુ+EN shows both."],
  ["કોઈ ખોટી પ્રોફાઇલ દેખાય તો? · I see a fake or wrong profile", "Open it and press Report. Only admins see reports."],
  ["મારી વિગતો કાઢી નાખવી છે · I want my details removed", "Message the admins from the bottom of any page."],
];

export default function FaqPage() {
  const { ok } = useRequireMember();
  if (!ok) return <Spinner />;
  return (
    <div className="space-y-5">
      <Title gu="પ્રશ્નો અને નિયમો" en="FAQ & rules" sub="How the directory works, who can do what, and what we expect of everyone." />
      <Card>
        <Heading>વારંવાર પૂછાતા પ્રશ્નો · Questions</Heading>
        <div className="space-y-2">
          {FAQ.map(([q, a]) => (
            <details key={q} className="rounded-lg border border-gold-300/50 bg-white/60 p-3">
              <summary className="cursor-pointer font-semibold text-maroon-800">{bi(q)}</summary>
              <p className="mt-2 text-sm">{a}</p>
            </details>
          ))}
        </div>
      </Card>
      <Card>
        <Heading>નિયમો · Rules for everyone</Heading>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          {CONDUCT.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
      </Card>
      <details className="rounded-2xl border border-gold-300/60 bg-paper p-5">
        <summary className="cursor-pointer font-serif text-lg font-semibold text-maroon-800">{bi("ભૂમિકાઓ · Who can do what")}</summary>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {ROLES.map(([role, who, can, cannot]) => (
            <div key={role} className="rounded-xl border border-gold-300/50 p-4">
              <div className="font-semibold text-maroon-800">{ROLE_LABEL[role]}</div>
              <p className="mb-2 text-sm text-muted">{who}</p>
              <ul className="mb-1 space-y-1 text-sm">
                {can.map((c) => (
                  <li key={c}>✓ {c}</li>
                ))}
              </ul>
              <ul className="space-y-1 text-sm text-maroon-700">
                {cannot.map((c) => (
                  <li key={c}>✗ {c}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
