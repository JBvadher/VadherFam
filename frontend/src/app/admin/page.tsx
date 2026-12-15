"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ADMIN_ROLES, api, handleAuthError, isAdmin, ROLE_LABEL, type Member, type Role } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { showPhone } from "@/lib/format";
import PersonPicker from "@/components/PersonPicker";
import InviteButton from "@/components/InviteButton";
import PhoneInput, { toE164 } from "@/components/PhoneInput";
import { Alert, Badge, Button, Card, Field, Heading, inputCls, LinkButton, Spinner, Title } from "@/components/ui";

type Event = { at: string; phone: string; action: string; target?: string };
type Tab = "requests" | "members" | "invite" | "activity";

export default function AdminPage() {
  const { ok, member: me } = useRequireMember(ADMIN_ROLES);
  const [tab, setTab] = useState<Tab>("requests");
  const [members, setMembers] = useState<Member[] | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [msg, setMsg] = useState("");

  const load = useCallback(() => {
    api<{ members: Member[] }>("/api/admin/members").then((r) => setMembers(r.members)).catch(handleAuthError);
    api<{ events: Event[] }>("/api/admin/audit").then((r) => setEvents(r.events)).catch(handleAuthError);
  }, []);
  useEffect(() => {
    if (ok) load();
  }, [ok, load]);

  if (!ok || !me || !members) return <Spinner />;

  async function setRole(phone: string, role: Role) {
    setMsg("");
    const warn: Partial<Record<Role, string>> = {
      admin: "Make this person an ADMIN? They will be able to approve, block and edit every family.",
      blocked: "Block this person? They will be logged out and can't log in.",
    };
    if (warn[role] && !window.confirm(warn[role])) return;
    await api("/api/admin/role", { body: { phone, role } }).catch((e) => setMsg(e.message));
    load();
  }
  async function link(phone: string, person_id: string) {
    setMsg("");
    await api("/api/admin/link", { body: { phone, person_id } }).catch((e) => setMsg(e.message));
    load();
  }

  const pending = members.filter((m) => m.role === "pending");
  const tabs: [Tab, string][] = [
    ["requests", `Requests (${pending.length})`],
    ["members", `Members (${members.length})`],
    ["invite", "Send a form"],
    ["activity", "Activity"],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title gu="એડમિન" en="Admin" sub={`You are logged in as ${ROLE_LABEL[me.role]}. See the Rules page for what each role may do.`} />
        <LinkButton href="/edit/?new=1" kind="gold">+ Add a new family</LinkButton>
      </div>
      <div className="flex flex-wrap gap-1 rounded-lg bg-gold-100 p-1 text-sm font-semibold">
        {tabs.map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-md px-3 py-2 ${tab === t ? "bg-white text-maroon-800 shadow" : "text-gold-700"}`}>
            {label}
          </button>
        ))}
      </div>
      {msg && <Alert>{msg}</Alert>}

      {tab === "requests" && (
        <div className="space-y-3">
          {pending.length === 0 && <Card><p className="text-sm text-muted">No one is waiting for approval.</p></Card>}
          {pending.map((m) => (
            <Request key={m.phone} m={m} onApprove={(pid) => (pid ? link(m.phone, pid) : Promise.resolve()).then(() => setRole(m.phone, "member"))} onBlock={() => setRole(m.phone, "blocked")} />
          ))}
        </div>
      )}

      {tab === "members" && (
        <Card>
          <ul className="divide-y divide-gold-100">
            {members.map((m) => (
              <MemberRow key={m.phone} m={m} me={me} setRole={setRole} link={link} />
            ))}
          </ul>
        </Card>
      )}

      {tab === "invite" && <InviteForm />}

      {tab === "activity" && (
        <Card>
          <Heading>Recent activity</Heading>
          <p className="mb-3 text-sm text-muted">Logins, searches, profile views and changes. Kept so misuse of numbers can be traced.</p>
          <ul className="space-y-1 text-xs">
            {events.map((e, i) => (
              <li key={i} className="flex gap-2 border-b border-gold-100 py-1">
                <span className="w-36 shrink-0 text-muted">{new Date(e.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                <span className="w-32 shrink-0">{showPhone("+" + e.phone)}</span>
                <span>
                  <b>{e.action}</b> {e.target ?? ""}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function Request({ m, onApprove, onBlock }: { m: Member; onApprove: (personId?: string) => void; onBlock: () => void }) {
  const [pick, setPick] = useState<{ id: string; full_name: string } | null>(null);
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-serif text-lg font-semibold text-maroon-800">{m.claimed_name ?? "(no name)"}</div>
          <div className="text-sm text-muted">
            {showPhone("+" + m.phone)} · signed up {m.created_at ? new Date(m.created_at).toLocaleDateString("en-IN") : ""}
          </div>
          {m.join_note && <p className="mt-2 rounded-lg bg-gold-100/60 p-2 text-sm">“{m.join_note}”</p>}
          {m.listed_household && (
            <p className="mt-2 text-xs text-gold-700">
              This number is printed in the family list for household <b>{m.listed_household}</b>. Still check it is really them (call them).
            </p>
          )}
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <Field label="Link to their entry in the directory (optional)">
          {pick ? (
            <div className="flex items-center gap-2 text-sm">
              <Badge>{pick.full_name}</Badge>
              <button className="text-xs underline" onClick={() => setPick(null)}>
                change
              </button>
            </div>
          ) : (
            <PersonPicker initial={m.claimed_name ?? ""} onPick={setPick} />
          )}
        </Field>
        <div className="flex gap-2">
          <Button onClick={() => onApprove(pick?.id)}>✓ Approve{pick ? " & link" : ""}</Button>
          <Button kind="danger" onClick={onBlock}>
            Block
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** Which roles `me` may give `m` (the server checks the same rules). Empty: `me` can't change this person. */
function rolesFor(me: Member, m: Member): Role[] {
  if (m.phone === me.phone || m.role === "superadmin") return [];
  if (me.role === "superadmin") return ["pending", "member", "admin", "blocked"];
  if (m.role === "admin") return [];
  return ["pending", "member", "blocked"];
}

function MemberRow({ m, me, setRole, link }: { m: Member; me: Member; setRole: (p: string, r: Role) => void; link: (p: string, id: string) => void }) {
  const [linking, setLinking] = useState(false);
  const options = rolesFor(me, m);
  const canManage = options.length > 0;
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{m.claimed_name || m.person_id || m.household_id || "—"}</div>
          <div className="text-xs text-muted">
            {showPhone("+" + m.phone)}
            {m.person_id && (
              <>
                {" · "}
                <Link href={`/person/?id=${m.person_id}`} className="underline">
                  profile
                </Link>
              </>
            )}
          </div>
        </div>
        {canManage ? (
          <select value={m.role} onChange={(e) => setRole(m.phone, e.target.value as Role)} className={`${inputCls.replace("w-full", "")} w-auto py-1.5 text-sm`}>
            {options.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        ) : (
          <Badge>{ROLE_LABEL[m.role]}{m.phone === me.phone ? " (you)" : ""}</Badge>
        )}
        {(canManage || m.phone === me.phone) && (
          <Button kind="ghost" onClick={() => setLinking((s) => !s)}>
            Link
          </Button>
        )}
        {canManage && m.role !== "superadmin" && (!isAdmin(m) || me.role === "superadmin") && (
          <InviteButton phone={m.phone} label="Password reset link" reset />
        )}
      </div>
      {linking && (
        <div className="mt-2">
          <PersonPicker
            initial={m.claimed_name ?? ""}
            onPick={(h) => {
              link(m.phone, h.id);
              setLinking(false);
            }}
          />
        </div>
      )}
    </li>
  );
}

function InviteForm() {
  const [cc, setCc] = useState("91");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [pick, setPick] = useState<{ id: string; full_name: string } | null>(null);
  const [ready, setReady] = useState(false);

  return (
    <Card>
      <Heading>Send a form link</Heading>
      <p className="mb-4 text-sm text-muted">
        Make a link that lets someone set a password and fill in their own details, already approved. Send it on WhatsApp. It works once, for 7
        days. To fill a form yourself instead, open the person&apos;s page and press Edit, or use “Add a new family”.
      </p>
      {!ready ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Their mobile number (recommended)" hint="Only this number can use the link.">
            <PhoneInput cc={cc} setCc={setCc} phone={phone} setPhone={setPhone} />
          </Field>
          <Field label="Name">
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Their entry in the directory (optional)" hint="Pick them if they are already in the list, so the form opens on their details.">
              {pick ? (
                <div className="flex items-center gap-2 text-sm">
                  <Badge>{pick.full_name}</Badge>
                  <button className="text-xs underline" onClick={() => setPick(null)}>
                    change
                  </button>
                </div>
              ) : (
                <PersonPicker onPick={setPick} />
              )}
            </Field>
          </div>
          <div>
            <Button onClick={() => setReady(true)}>Next</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <InviteButton personId={pick?.id} phone={phone ? toE164(phone, cc) : undefined} name={name || pick?.full_name} label="Create the link" />
          <Button kind="ghost" onClick={() => setReady(false)}>
            ← Back
          </Button>
        </div>
      )}
    </Card>
  );
}
