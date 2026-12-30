"use client";

import { useState } from "react";
import { api, type HideGroup, type Household, type Person } from "@/lib/api";
import { HIDE_OPTIONS, MARITAL, RELATIONS, WORK_TYPES } from "@/lib/format";
import { bi } from "@/lib/lang";
import OccupationPicker from "./OccupationPicker";
import { Alert, Button, Card, Field, Heading, inputCls } from "./ui";

type Values = Record<string, string | boolean>;
const OTHER = "__other";

const BLOOD = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function initial(p?: Person): Values {
  const v: Values = {};
  const keys = [
    "full_name", "full_name_en", "gender", "birth_date", "anniversary_date", "birth_year", "marital_status", "father_or_husband", "relation_to_head",
    "relation_en", "education", "education_detail", "occupation_type", "occupation", "business_name", "business_details",
    "work_place", "mobile", "whatsapp", "email", "blood_group", "about", "address_text", "city", "country", "inlaws_text",
  ] as const;
  for (const k of keys) v[k] = p?.[k] != null ? String(p[k]) : "";
  v.is_deceased = !!p?.is_deceased;
  v.show_address = !!p?.show_address;
  v.show_contact = !!p?.show_contact;
  v.occupations = (p?.occupations ?? []).join(",");
  // what to hide from people outside the family; the old "hide contact" switch is now the "contact" choice
  const hidden = new Set<HideGroup>(p?.hidden ?? []);
  if (p?.hide_contact) hidden.add("contact");
  v.hidden = [...hidden].sort().join(",");
  return v;
}

function initialHousehold(h?: Household): Values {
  return {
    residence_text: h?.residence_text ?? "",
    city: h?.city ?? "",
    phones: (h?.phones ?? []).join(", "),
    hide_phones: !!h?.hide_phones,
    show_address: !!h?.show_address,
    lat: h?.location?.precision === "pin" ? String(h.location.lat) : "",
    lng: h?.location?.precision === "pin" ? String(h.location.lng) : "",
  };
}

// which boxes belong to each privacy group (mirrors HIDE_GROUPS in backend/src/handlers/directory.py)
const GROUP_FIELDS: Record<string, string[]> = {
  contact: ["mobile", "whatsapp", "email"],
  birth: ["birth_year", "birth_date", "anniversary_date"],
  address: ["address_text"],
  work: ["occupation", "occupations", "occupation_type", "business_name", "business_details", "work_place"],
  education: ["education", "education_detail"],
  inlaws: ["inlaws_text"],
  about: ["about"],
};
const HIDEABLE = new Set([...Object.values(GROUP_FIELDS).flat(), "blood_group", "marital_status", "father_or_husband", "gender", "full_name_en"]);

export default function ProfileForm({
  person,
  household,
  householdId,
  newHousehold,
  isAdmin,
  thisIsMe,
  onSaved,
}: {
  person?: Person;
  household?: Household;
  householdId?: string;
  newHousehold?: boolean;
  isAdmin: boolean;
  thisIsMe?: boolean;
  onSaved: (p: Person) => void;
}) {
  const [v, setV] = useState<Values>(() => initial(person));
  const [hv, setHv] = useState<Values>(() => initialHousehold(household));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editHousehold = newHousehold || household?.can_edit;
  const by = Number(String(v.birth_date || "").slice(0, 4) || v.birth_year || 0);
  const young = !by || new Date().getFullYear() - by < 20;
  // relations come from the printed family book; only admins change them there
  const relLocked = !isAdmin && !!person && person.source !== "web";
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV((s) => ({ ...s, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const setH = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setHv((s) => ({ ...s, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const hidden = new Set(String(v.hidden).split(",").filter(Boolean));
  const toggleHidden = (g: string) => {
    const next = new Set(hidden);
    if (next.has(g)) next.delete(g);
    else next.add(g);
    setV((s) => ({ ...s, hidden: [...next].sort().join(",") }));
  };
  const knownRelation = RELATIONS.find(([gu]) => gu === v.relation_to_head);
  const [otherRelation, setOtherRelation] = useState(!!v.relation_to_head && !knownRelation);
  const pickRelation = (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (e.target.value === OTHER) return setOtherRelation(true);
    setOtherRelation(false);
    const r = RELATIONS.find(([gu]) => gu === e.target.value);
    setV((s) => ({ ...s, relation_to_head: r?.[0] ?? "", relation_en: r?.[1] ?? "" }));
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const before = initial(person);
    const changed: Values = {};
    for (const [k, val] of Object.entries(v)) if (val !== before[k] || !person) changed[k] = val;
    if (changed.birth_date) delete changed.birth_year;
    const body: Record<string, unknown> = { ...changed };
    if ("hidden" in changed) {
      body.hidden = String(changed.hidden).split(",").filter(Boolean);
      body.hide_contact = false; // replaced by the "contact" choice
    }
    if ("occupations" in changed) body.occupations = String(changed.occupations).split(",").filter(Boolean);
    const hb = initialHousehold(household);
    const hchanged: Record<string, unknown> = {};
    if (editHousehold)
      for (const [k, val] of Object.entries(hv))
        if (val !== hb[k]) hchanged[k] = k === "phones" ? String(val).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean) : val;
    try {
      const r = await api<{ person: Person }>("/api/person/save", {
        body: {
          person_id: person?.id,
          household_id: householdId,
          new_household: newHousehold,
          this_is_me: thisIsMe,
          person: body,
          household: hchanged,
        },
      });
      onSaved(r.person);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  // key details a person must fill in about themselves (admins and family filling for others are not forced)
  const REQUIRED = new Set(thisIsMe ? ["full_name", "gender", "birth_date", "marital_status", "education", "occupation_type", "mobile", "city"] : ["full_name", "gender"]);
  const groupOf = (k: string) => HIDE_OPTIONS.find(([g]) => GROUP_FIELDS[g]?.includes(k))?.[0];
  /** The lock next to a box: hides just this detail from people outside the family. */
  const lock = (k: string) => {
    if (!HIDEABLE.has(k)) return null;
    const g = groupOf(k);
    const byGroup = !!g && hidden.has(g);
    const on = byGroup || hidden.has(k);
    return (
      <button
        type="button"
        onClick={() => !byGroup && toggleHidden(k)}
        title={on ? "Hidden from people outside the family" : "Visible to members"}
        aria-pressed={on}
        className={`ml-2 rounded px-1.5 py-0.5 text-[11px] font-normal ${on ? "bg-maroon-700 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}
      >
        {on ? bi("🔒 છુપું · Hidden") : bi("🔓 દેખાય · Shown")}
      </button>
    );
  };
  const label = (k: string, l: string) => (
    <span className="inline-flex flex-wrap items-center">
      {bi(l)}
      {REQUIRED.has(k) && <span className="ml-0.5 text-maroon-700">*</span>}
      {lock(k)}
    </span>
  );
  const text = (k: string, l: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <Field label={label(k, l)} hint={hint}>
      <input value={String(v[k] ?? "")} onChange={set(k)} className={inputCls} required={REQUIRED.has(k)} {...props} />
    </Field>
  );

  return (
    <form onSubmit={save} className="space-y-6">
      <Card>
        <Heading>અંગત વિગત · Personal</Heading>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("full_name", "પૂરું નામ (ગુજરાતી) · Full name", { required: true, placeholder: "અટક નામ પિતાનું નામ" })}
          {text("full_name_en", "Name in English", { placeholder: "Vadher Rameshbhai Kanjibhai" })}
          <Field label={label("gender", "જાતિ · Gender")}>
            <select value={String(v.gender)} onChange={set("gender")} className={inputCls} required={REQUIRED.has("gender")}>
              <option value="">—</option>
              <option value="M">પુરુષ · Male</option>
              <option value="F">સ્ત્રી · Female</option>
            </select>
          </Field>
          {text("birth_date", "જન્મ તારીખ · Date of birth", { type: "date" }, "Only you, your family and admins see the full date; others see the age.")}
          {text("anniversary_date", "લગ્નતિથિ · Wedding anniversary", { type: "date" }, "Optional. Used only for the community's greetings list.")}
          <Field label={label("marital_status", "લગ્ન · Marital status")}>
            <select value={String(v.marital_status)} onChange={set("marital_status")} className={inputCls} required={REQUIRED.has("marital_status")}>
              <option value="">—</option>
              {Object.entries(MARITAL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          {text("father_or_husband", "પિતા / પતિનું નામ · Father's / husband's name", { disabled: relLocked }, relLocked ? "છાપેલી યાદી પ્રમાણે. બદલવા એડમિનને પૂછો. · As in the printed book. Ask an admin to change it." : undefined)}
          <Field label="સંબંધ · Relation to head of family" hint={relLocked ? "છાપેલી યાદી પ્રમાણે. બદલવા એડમિનને પૂછો. · As in the printed book. Ask an admin to change it." : undefined}>
            <select value={otherRelation ? OTHER : String(v.relation_to_head)} onChange={pickRelation} className={inputCls} disabled={relLocked}>
              <option value="">—</option>
              {RELATIONS.map(([gu, en]) => (
                <option key={gu} value={gu}>
                  {gu} · {en}
                </option>
              ))}
              <option value={OTHER}>બીજું · Other…</option>
            </select>
          </Field>
          {otherRelation ? (
            <div className="grid grid-cols-2 gap-2">
              {text("relation_to_head", "સંબંધ (ગુજરાતી) · Relation", { placeholder: "e.g. ભાણી", disabled: relLocked })}
              {text("relation_en", "Relation (English)", { placeholder: "e.g. Niece", disabled: relLocked })}
            </div>
          ) : (
            <div />
          )}
          <div className="sm:col-span-2">
            {text(
              "inlaws_text",
              v.gender === "F" ? "પિયર / મોસાળ · Parents' family / mother's side" : "સાસરું / મોસાળ · In-laws / mother's side",
              { placeholder: "Name, village" },
              "Only for this person.",
            )}
          </div>
          <Field label={label("blood_group", "બ્લડ ગ્રુપ · Blood group")}>
            <select value={String(v.blood_group)} onChange={set("blood_group")} className={inputCls}>
              {BLOOD.map((b) => (
                <option key={b} value={b}>
                  {b || "—"}
                </option>
              ))}
            </select>
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" checked={!!v.is_deceased} onChange={set("is_deceased")} /> સ્વર્ગસ્થ · Passed away
          </label>
        </div>
      </Card>

      <Card>
        <Heading>અભ્યાસ અને વ્યવસાય · Education & work</Heading>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("education", "અભ્યાસ · Education", { placeholder: "B.Com, MBBS, 12th…" })}
          {text("education_detail", "ક્યાંથી · College / school, year")}
          <Field label={label("occupation_type", "કામનો પ્રકાર · Type of work")}>
            <select value={String(v.occupation_type)} onChange={set("occupation_type")} className={inputCls} required={REQUIRED.has("occupation_type")}>
              <option value="">—</option>
              {Object.entries(WORK_TYPES).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <span className="mb-1 block text-sm font-semibold text-ink">{label("occupations", "તમારું કામ પસંદ કરો · Choose your occupation")}</span>
            <OccupationPicker value={String(v.occupations).split(",").filter(Boolean)} onChange={(x) => setV((s) => ({ ...s, occupations: x.join(",") }))} />
            <span className="mt-1 block text-xs text-muted">
              {bi("લખીને શોધો અને એકથી વધુ પસંદ કરી શકો. કામ પ્રમાણે શોધતા લોકોને તમે આના આધારે જ દેખાશો. · Type to search; you can choose more than one. People searching by work find you by exactly these.")}
            </span>
          </div>
          {text("occupation", "હોદ્દો / કામની વિગત · Job title or details", { placeholder: "દા.ત. સિનિયર એકાઉન્ટન્ટ · e.g. Senior accountant" })}
          {text("business_name", "ફર્મ / કંપની · Business or employer name")}
          {text("work_place", "ક્યાં · Work city / address")}
          <div className="sm:col-span-2">
            <Field label={label("business_details", "વિગત · What do you do? (products, services, speciality)")}>
              <textarea value={String(v.business_details)} onChange={set("business_details")} rows={3} className={inputCls} />
            </Field>
          </div>
        </div>
      </Card>

      <Card>
        <Heading>સંપર્ક · Contact</Heading>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("mobile", "મોબાઈલ · Mobile", { inputMode: "tel", placeholder: "98xxx xxxxx" })}
          {text("whatsapp", "WhatsApp (if different)", { inputMode: "tel" })}
          {text("email", "ઇમેઇલ · Email", { type: "email" })}
          <div />
          {young && (
            <label className="flex items-start gap-2 text-sm sm:col-span-2">
              <input type="checkbox" className="mt-1" checked={!!v.show_contact} onChange={set("show_contact")} />
              <span>{bi("20 વર્ષથી નાના (કે ઉંમર ખબર ન હોય) તેમનો નંબર ફક્ત પરિવાર અને એડમિન જુએ છે. બધાને બતાવવો હોય તો અહીં ટિક કરો. · Numbers of anyone under 20 (or whose age isn't known) are seen only by the family and admins. Tick to show it to all members.")}</span>
            </label>
          )}
          <div className="sm:col-span-2">
            {text("address_text", "પોતાનું સરનામું · Own address (only if you live away from the family)", { placeholder: "e.g. studying or working in another city" })}
            <label className="mt-1 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={!!v.show_address} onChange={set("show_address")} />
              <span>{bi("પૂરું સરનામું બધા સભ્યોને બતાવો (નહીં તો ફક્ત શહેર દેખાય છે) · Show the full address to all members (otherwise only the city shows)")}</span>
            </label>
          </div>
          {text("city", "શહેર · City")}
          {text("country", "દેશ · Country", { placeholder: "India" })}
          <div className="sm:col-span-2">
            <Field label={label("about", "વિશે · About")}>
              <textarea value={String(v.about)} onChange={set("about")} rows={3} className={inputCls} />
            </Field>
          </div>
        </div>
      </Card>

      <Card>
        <Heading>ગોપનીયતા · Privacy</Heading>
        <p className="mb-3 text-sm text-muted">
          {bi("આ વિગતો ફક્ત પરિવાર અને એડમિન જોઈ શકે · Hide these from everyone except this family and the admins.")} Hidden details also don&apos;t
          show up in searches.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {HIDE_OPTIONS.map(([g, label]) => (
            <label key={g} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={hidden.has(g)} onChange={() => toggleHidden(g)} /> 🔒 {bi(label)}
            </label>
          ))}
        </div>
      </Card>

      {editHousehold && (
        <Card>
          <Heading>પરિવારનું ઘર · Family home</Heading>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="ઘરનું સરનામું · Home address" hint="Write the society and a well-known landmark nearby (e.g. ‘12 Gulab Society, near the big temple, Anand’). The map uses it.">
                <textarea value={String(hv.residence_text)} onChange={setH("residence_text")} rows={2} className={inputCls} />
              </Field>
            </div>
            <Field label="શહેર / ગામ · City or village">
              <input value={String(hv.city)} onChange={setH("city")} className={inputCls} />
            </Field>
            <Field label="ઘરના ફોન · Family phone numbers" hint="Separate with commas.">
              <input value={String(hv.phones)} onChange={setH("phones")} className={inputCls} />
            </Field>
            <label className="flex items-start gap-2 text-sm sm:col-span-2">
              <input type="checkbox" className="mt-1" checked={!!hv.show_address} onChange={setH("show_address")} />
              <span>{bi("ઘરનું પૂરું સરનામું બધા સભ્યોને બતાવો. નહીં તો બીજાને ફક્ત શહેર/ગામ અને વતન દેખાય છે, અને નકશા પર ઘર નહીં પણ ગામ દેખાય છે. · Show the full home address to all members. Otherwise others see only the city or village and native place, and the map shows the town, not the house.")}</span>
            </label>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={!!hv.hide_phones} onChange={setH("hide_phones")} /> 🔒{" "}
              {bi("ઘરના ફોન છુપાવો · Hide the family numbers from people outside the family")}
            </label>
            {isAdmin && (
              <>
                <Field label="Map pin latitude (admin)" hint="Optional. Overrides the address lookup, e.g. 22.5645">
                  <input value={String(hv.lat)} onChange={setH("lat")} className={inputCls} inputMode="decimal" />
                </Field>
                <Field label="Map pin longitude (admin)" hint="e.g. 72.9289. Copy both from Google Maps (long-press the house).">
                  <input value={String(hv.lng)} onChange={setH("lng")} className={inputCls} inputMode="decimal" />
                </Field>
              </>
            )}
          </div>
        </Card>
      )}

      {error && <Alert>{error}</Alert>}
      <div className="sticky bottom-3 flex justify-end">
        <Button disabled={busy} className="px-8 py-3 text-base shadow-lg">
          {busy ? "Saving…" : "સાચવો · Save"}
        </Button>
      </div>
    </form>
  );
}
