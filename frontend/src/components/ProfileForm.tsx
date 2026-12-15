"use client";

import { useState } from "react";
import { api, type Household, type Person } from "@/lib/api";
import { MARITAL, WORK_TYPES } from "@/lib/format";
import { Alert, Button, Card, Field, Heading, inputCls } from "./ui";

type Values = Record<string, string | boolean>;

const BLOOD = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function initial(p?: Person): Values {
  const v: Values = {};
  const keys = [
    "full_name", "full_name_en", "gender", "birth_date", "birth_year", "marital_status", "father_or_husband", "relation_to_head",
    "relation_en", "education", "education_detail", "occupation_type", "occupation", "business_name", "business_details",
    "work_place", "mobile", "whatsapp", "email", "blood_group", "about", "address_text", "city", "country",
  ] as const;
  for (const k of keys) v[k] = p?.[k] != null ? String(p[k]) : "";
  v.hide_contact = !!p?.hide_contact;
  v.is_deceased = !!p?.is_deceased;
  return v;
}

function initialHousehold(h?: Household): Values {
  return {
    residence_text: h?.residence_text ?? "",
    city: h?.city ?? "",
    inlaws_text: h?.inlaws_text ?? "",
    phones: (h?.phones ?? []).join(", "),
    lat: h?.location?.precision === "pin" ? String(h.location.lat) : "",
    lng: h?.location?.precision === "pin" ? String(h.location.lng) : "",
  };
}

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
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV((s) => ({ ...s, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const setH = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setHv((s) => ({ ...s, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const before = initial(person);
    const changed: Values = {};
    for (const [k, val] of Object.entries(v)) if (val !== before[k] || !person) changed[k] = val;
    if (changed.birth_date) delete changed.birth_year;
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
          person: changed,
          household: hchanged,
        },
      });
      onSaved(r.person);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const text = (k: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <Field label={label} hint={hint}>
      <input value={String(v[k] ?? "")} onChange={set(k)} className={inputCls} {...props} />
    </Field>
  );

  return (
    <form onSubmit={save} className="space-y-6">
      <Card>
        <Heading>અંગત વિગત · Personal</Heading>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("full_name", "પૂરું નામ (ગુજરાતી) · Full name", { required: true, placeholder: "અટક નામ પિતાનું નામ" })}
          {text("full_name_en", "Name in English", { placeholder: "Vadher Rameshbhai Kanjibhai" })}
          <Field label="જાતિ · Gender">
            <select value={String(v.gender)} onChange={set("gender")} className={inputCls}>
              <option value="">—</option>
              <option value="M">પુરુષ · Male</option>
              <option value="F">સ્ત્રી · Female</option>
            </select>
          </Field>
          {text("birth_date", "જન્મ તારીખ · Date of birth", { type: "date" }, "Only you, your family and admins see the full date; others see the age.")}
          <Field label="લગ્ન · Marital status">
            <select value={String(v.marital_status)} onChange={set("marital_status")} className={inputCls}>
              <option value="">—</option>
              {Object.entries(MARITAL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          {text("father_or_husband", "પિતા / પતિનું નામ · Father's / husband's name")}
          {text("relation_to_head", "સંબંધ · Relation to head of family", { placeholder: "પુત્ર, પત્ની, પુત્રવધૂ…" })}
          {text("relation_en", "Relation (English)", { placeholder: "Son, Wife, Daughter-in-law…" })}
          <Field label="બ્લડ ગ્રુપ · Blood group">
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
          <Field label="કામનો પ્રકાર · Type of work">
            <select value={String(v.occupation_type)} onChange={set("occupation_type")} className={inputCls}>
              <option value="">—</option>
              {Object.entries(WORK_TYPES).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          {text("occupation", "હોદ્દો / કામ · Occupation", { placeholder: "Doctor, CA, teacher, borewell…" }, "Used when family search for a doctor, CA, etc.")}
          {text("business_name", "ફર્મ / કંપની · Business or employer name")}
          {text("work_place", "ક્યાં · Work city / address")}
          <div className="sm:col-span-2">
            <Field label="વિગત · What do you do? (products, services, speciality)">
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
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" checked={!!v.hide_contact} onChange={set("hide_contact")} /> Show my mobile and email only to my family and admins
          </label>
          <div className="sm:col-span-2">
            {text("address_text", "પોતાનું સરનામું · Own address (only if you live away from the family)", { placeholder: "e.g. studying or working in another city" })}
          </div>
          {text("city", "શહેર · City")}
          {text("country", "દેશ · Country", { placeholder: "India" })}
          <div className="sm:col-span-2">
            <Field label="વિશે · About">
              <textarea value={String(v.about)} onChange={set("about")} rows={3} className={inputCls} />
            </Field>
          </div>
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
            <div className="sm:col-span-2">
              <Field label="સાસરું / મોસાળ · In-laws">
                <input value={String(hv.inlaws_text)} onChange={setH("inlaws_text")} className={inputCls} />
              </Field>
            </div>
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
