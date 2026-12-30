"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, go, handleAuthError, isAdmin, ROLE_LABEL, type HelpSummary, type Member, type Role } from "@/lib/api";
import { BusinessSuggestions, Greetings, PendingPosts, WaitingVolunteers } from "@/components/AdminCommunity";
import HelpCard from "@/components/HelpCard";
import { useRequireMember } from "@/lib/useMember";
import { refreshWaiting } from "@/lib/useWaiting";
import { showPhone } from "@/lib/format";
import SearchSelect from "@/components/SearchSelect";
import { ClearAll, SearchInput } from "@/components/SearchBar";
import PersonPicker from "@/components/PersonPicker";
import InviteButton from "@/components/InviteButton";
import PhoneInput, { toE164 } from "@/components/PhoneInput";
import { Alert, Badge, Button, Card, Field, Heading, inputCls, LinkButton, Spinner, Title } from "@/components/ui";
import { HowItWorks, Intro } from "@/components/Guide";
import MatrimonyAdmin from "@/components/MatrimonyAdmin";

type Event = { at: string; phone: string; name?: string; action: string; target?: string; detail?: string };
type Feedback = { id: string; at: string; kind: string; text: string; phone: string; person_id?: string | null; person_name?: string | null; status: string };
type Tab = "matrimony" | "requests" | "members" | "invite" | "inbox" | "activity" | "greetings" | "business";

export default function AdminPage() {
  const { ok: approved, member: me } = useRequireMember();
  const full = isAdmin(me);
  const matAdmin = !!me && (me.role === "superadmin" || !!me.matrimony_admin);
  const ok = approved && (full || matAdmin);
  const [tab, setTab] = useState<Tab>("requests");
  useEffect(() => {
    if (approved && !full && !matAdmin) go("/");
    if (approved && !full && matAdmin) setTab("matrimony");
  }, [approved, full, matAdmin]);
  const [posts, setPosts] = useState(0);
  const [vols, setVols] = useState(0);
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (h === "greetings" || h === "matrimony" || h === "inbox" || h === "requests") setTab(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [inbox, setInbox] = useState<Feedback[]>([]);
  const [help, setHelp] = useState<HelpSummary[]>([]);
  const [msg, setMsg] = useState("");

  const load = useCallback(() => {
    api<{ members: Member[] }>("/api/admin/members").then((r) => setMembers(r.members)).catch(handleAuthError);
    api<{ items: Feedback[] }>("/api/admin/feedback").then((r) => setInbox(r.items)).catch(handleAuthError);
    api<{ requests: HelpSummary[] }>("/api/help").then((r) => setHelp(r.requests.filter((x) => x.status === "pending"))).catch(handleAuthError);
  }, []);
  useEffect(() => {
    if (ok && full) load();
  }, [ok, full, load]);

  if (!ok || !me) return <Spinner />;
  if (!full)
    return (
      <div className="space-y-5">
        <Title gu="લગ્ન વિષયક એડમિન" en="Matrimony admin" sub="Check bio data and set parents. Only matrimony admins see this." />
        <MatrimonyAdmin superAdmin={false} />
      </div>
    );
  if (!members) return <Spinner />;

  async function setRole(phone: string, role: Role) {
    setMsg("");
    const warn: Partial<Record<Role, string>> = {
      admin: "Make this person an ADMIN? They will be able to approve, block and edit every family.",
      blocked: "Block this person? They will be logged out and can't log in.",
    };
    if (warn[role] && !window.confirm(warn[role])) return;
    try {
      await api("/api/admin/role", { body: { phone, role } });
      // made an admin: their request is answered, so it stops showing as waiting
      const asked = role === "admin" ? inbox.filter((f) => f.phone === phone && f.kind === "admin_request" && f.status === "open") : [];
      await Promise.all(asked.map((f) => api("/api/admin/feedback/done", { body: { id: f.id } })));
    } catch (e) {
      setMsg((e as Error).message);
    }
    load();
    refreshWaiting();
  }
  async function link(phone: string, person_id: string) {
    setMsg("");
    await api("/api/admin/link", { body: { phone, person_id } }).catch((e) => setMsg(e.message));
    load();
  }

  const pending = members.filter((m) => m.role === "pending");
  const open = inbox.filter((f) => f.status === "open");
  const tabs: [Tab, string][] = [
    ["requests", `વિનંતીઓ · Requests (${pending.length + help.length + posts + vols})`],
    ["members", `સભ્યો · Members (${members.length})`],
    ["invite", "Send a form"],
    ["inbox", `સંદેશા · Messages (${open.length})`],
    ["greetings", "Greetings"],
    ["business", "વ્યવસાય · Businesses"],
    ["activity", "Activity"],
  ];
  if (matAdmin) tabs.splice(4, 0, ["matrimony", "લગ્ન વિષયક · Matrimony"]);
  async function done(id: string) {
    await api("/api/admin/feedback/done", { body: { id } }).catch((e) => setMsg(e.message));
    load();
    refreshWaiting();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {me.role === "superadmin" ? (
          <Title gu="સુપર એડમિન" en="Super admin" sub="You can do everything here, including making and removing admins." />
        ) : (
          <Title gu="એડમિન" en="Admin" sub="Approve and help members. See FAQ & rules (bottom of the page) for what each role may do." />
        )}
        <LinkButton href="/edit/?new=1" kind="gold">+ Add a new family</LinkButton>
      </div>
      <Intro page="admin" />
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
          <PendingPosts onCount={setPosts} />
          <WaitingVolunteers onCount={setVols} />
          {help.length > 0 && (
            <Card>
              <Heading>Help requests waiting for admins ({help.length})</Heading>
              <ul className="space-y-3">
                {help.map((r) => (
                  <HelpCard key={r.id} r={r} />
                ))}
              </ul>
            </Card>
          )}
          {pending.length === 0 && <Card><p className="text-sm text-muted">No one is waiting for approval.</p></Card>}
          {pending.map((m) => (
            <Request key={m.phone} m={m} onApprove={(pid) => (pid ? link(m.phone, pid) : Promise.resolve()).then(() => setRole(m.phone, "member"))} onBlock={() => setRole(m.phone, "blocked")} />
          ))}
          {members.filter((m) => m.role !== "pending" && !m.person_id && m.suggestion?.person_id).length > 0 && (
            <Card>
              <Heading>Members not linked to their entry yet</Heading>
              <ul className="divide-y divide-gold-100 text-sm">
                {members
                  .filter((m) => m.role !== "pending" && !m.person_id && m.suggestion?.person_id)
                  .map((m) => (
                    <li key={m.phone} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span>
                        <b>{m.display_name || showPhone("+" + m.phone)}</b> looks like <b>{m.suggestion?.person_name}</b> ({m.suggestion?.how})
                      </span>
                      <Button kind="outline" onClick={() => link(m.phone, m.suggestion!.person_id!)}>
                        Link
                      </Button>
                    </li>
                  ))}
              </ul>
            </Card>
          )}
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

      {tab === "inbox" && (
        <Card>
          <Heading>Suggestions, messages and reports</Heading>
          {inbox.length === 0 && <p className="text-sm text-muted">Nothing yet.</p>}
          <ul className="space-y-3">
            {inbox.map((f) => {
              const who = members.find((m) => m.phone === f.phone);
              return (
                <li key={f.id} className={`rounded-lg border p-3 text-sm ${f.status === "open" ? "border-gold-300 bg-white" : "border-stone-200 bg-stone-50 text-muted"}`}>
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone={f.kind === "report" ? "maroon" : f.kind === "admin_request" ? "green" : "gold"}>{f.kind === "admin_request" ? "🛡 wants to be an admin" : f.kind}</Badge>
                    <span>{new Date(f.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                    <span>
                      from <b>{who?.display_name || "—"}</b> {showPhone("+" + f.phone)}
                    </span>
                    {f.person_id && (
                      <Link href={`/person/?id=${f.person_id}`} className="underline">
                        about {f.person_name ?? f.person_id}
                      </Link>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap">{f.text}</p>
                  {f.status === "open" && (
                    <div className="mt-2">
                      <Button kind="ghost" onClick={() => done(f.id)}>
                        ✓ Mark as done
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {tab === "greetings" && <Greetings />}

      {tab === "business" && <BusinessSuggestions />}

      {tab === "activity" && <Activity />}

      {tab === "matrimony" && matAdmin && <MatrimonyAdmin superAdmin={me.role === "superadmin"} />}
      <HowItWorks page="admin" />
    </div>
  );
}

const WHAT = Object.entries({
  login: "લોગિન · Logins", search: "શોધ · Searches", view_person: "પ્રોફાઇલ જોઈ · Profile views", edit_person: "ફેરફાર · Edits",
  add_person: "ઉમેરેલા લોકો · People added", set_role: "ભૂમિકા બદલી · Role changes", invite: "લિંક · Links", refused: "ના પાડેલી ક્રિયા · Refused actions",
  sent_: "સંદેશ અને ફરિયાદ · Messages and reports", signup: "નોંધણી · Sign-ups",
}).map(([value, label]) => ({ value, label }));
const DAYS = [{ value: "1", label: "આજે · Today" }, { value: "30", label: "30 દિવસ · 30 days" }, { value: "90", label: "90 દિવસ · 90 days" }];

function Activity() {
  const [who, setWho] = useState("");
  const [what, setWhat] = useState("");
  const [days, setDays] = useState("7");
  const [events, setEvents] = useState<Event[] | null>(null);
  const search = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      setEvents(null);
      api<{ events: Event[] }>("/api/admin/audit", { query: { who, what, days } }).then((r) => setEvents(r.events)).catch(handleAuthError);
    },
    [who, what, days],
  );
  useEffect(() => {
    search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Card>
      <Heading>Activity of all members</Heading>
      <p className="mb-3 text-sm text-muted">Logins, searches, profile views and changes, newest first. Kept so misuse of numbers can be traced.</p>
      <ClearAll show={!!(who || what || days !== "7")} onClear={() => { setWho(""); setWhat(""); setDays("7"); }} />
      <form onSubmit={search} className="mb-4 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <SearchInput value={who} onChange={setWho} placeholder="કોણ: નામ કે મોબાઈલ · Who: name or mobile number" />
        <SearchSelect value={what} onChange={setWhat} options={WHAT} placeholder="બધું · Everything" />
        <SearchSelect value={days === "7" ? "" : days} onChange={(d) => setDays(d || "7")} options={DAYS} placeholder="7 દિવસ · 7 days" />
        <Button>Search</Button>
      </form>
      {!events ? (
        <Spinner />
      ) : events.length === 0 ? (
        <p className="text-sm text-muted">No activity found.</p>
      ) : (
        <ul className="space-y-1 text-xs">
          {events.map((e, i) => (
            <li key={i} className="grid grid-cols-[8.5rem_1fr] gap-x-2 border-b border-gold-100 py-1 sm:grid-cols-[9rem_14rem_1fr]">
              <span className="text-muted">{new Date(e.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
              <span>
                <b>{e.name || "—"}</b> {showPhone("+" + e.phone)}
              </span>
              <span className="col-span-2 sm:col-span-1">
                <b>{e.action}</b> {e.target ?? ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Request({ m, onApprove, onBlock }: { m: Member; onApprove: (personId?: string) => void; onBlock: () => void }) {
  const [pick, setPick] = useState<{ id: string; full_name: string } | null>(
    m.suggestion?.person_id ? { id: m.suggestion.person_id, full_name: m.suggestion.person_name ?? m.suggestion.person_id } : null,
  );
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-serif text-lg font-semibold text-maroon-800">{m.claimed_name ?? "(no name)"}</div>
          <div className="text-sm text-muted">
            {showPhone("+" + m.phone)} · signed up {m.created_at ? new Date(m.created_at).toLocaleDateString("en-IN") : ""}
          </div>
          {m.join_note && <p className="mt-2 rounded-lg bg-gold-100/60 p-2 text-sm">“{m.join_note}”</p>}
          {m.suggestion && (
            <p className="mt-2 rounded-lg border border-gold-300 bg-gold-100/50 p-2 text-xs text-gold-700">
              Match by mobile number ({m.suggestion.how}): family of <b>{m.suggestion.head_name}</b>
              {m.suggestion.person_name && (
                <>
                  , probably <b>{m.suggestion.person_name}</b>
                </>
              )}
              . Call them to check before you approve.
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
          <div className="font-semibold">{m.display_name || m.claimed_name || "—"}</div>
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
