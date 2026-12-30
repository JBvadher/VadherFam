"use client";

import { useMemo } from "react";
import { occupationOptions, useOccupations } from "@/lib/occupations";
import SearchSelect from "./SearchSelect";

/** Choose one or more occupations by typing in Gujarati or English. */
export default function OccupationPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const c = useOccupations();
  const options = useMemo(() => occupationOptions(c), [c]);
  return (
    <SearchSelect
      multi
      options={options}
      disabled={!c}
      value={value}
      onChange={(v) => onChange(v.slice(0, c?.max ?? 6))}
      placeholder="કામ શોધો: બોરવેલ, હાર્ડવેર, શિક્ષક… · Search work: borewell, hardware, teacher…"
    />
  );
}
