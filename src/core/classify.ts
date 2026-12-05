import type { Activity } from "./schema.ts";

export interface ClassifyInput {
  name: string;
  category: string | null;
  group: string | null;
  audience: string | null;
}

export interface Classification {
  activity: Activity;
  tags: string[];
  /** False when no rule recognised the session, so a new rule may be needed. */
  recognised: boolean;
}

/** Ordered: the first matching rule decides the activity. Patterns run against all source fields joined. */
const ACTIVITY_RULES: Array<[Activity, RegExp]> = [
  ["closed", /\b(pool )?closed\b|\bclosure\b/i],
  ["lessons", /\blessons?\b|\brookie lifeguard\b|\bschool swimming\b|\bbe water confident\b|\bbe a (better )?swimmer\b/i],
  ["club", /\bclub\b|\bmasters\b/i],
  ["aqua-fitness", /\baqua ?(aerobics|fit|deep|zumba|jog)\b|\baquanatal\b|\bwater workouts?\b/i],
  ["fun-session", /\binflatables?\b|\bfun session\b|\baqua ?run\b|\bobstacle\b|\bsplash\b/i],
  ["lane-swim", /\blanes?\b(?! are available)/i],
  ["family-swim", /\bfamily\b|\bunder 5'?s\b|\bparent\b|\btoddler\b|\badult (&|and) child\b/i],
  ["general-swim", /\bswim(ming)?\b/i],
];

const TAG_RULES: Array<[string, RegExp]> = [
  ["adults", /\badults? only\b|\badult swimming\b/i],
  ["juniors", /\bjuniors? only\b/i],
  ["women-only", /\bwom[ae]n'?s?( only| swimming)\b|\bladies\b/i],
  ["men-only", /\bm[ae]n'?s?( only| swimming)\b/i],
  ["over-50s", /\b(aged )?50 and over\b|\bover 50s?\b|\bsenior swimming\b/i],
  ["over-60s", /\b(aged )?60 and over\b|\bover 60s?\b/i],
  ["quiet", /\bquiet\b|\bsensory\b/i],
  ["inclusive", /\binclusive\b/i],
  ["disability", /\bdisability\b|\bdisabled\b/i],
  ["under-5s", /\bunder 5'?s\b/i],
  ["lane-slow", /\bslow lanes?\b/i],
  ["lane-medium", /\bmedium lanes?\b/i],
  ["lane-fast", /\bfast lanes?\b/i],
  ["private", /\bprivate\b|\bone 2 one\b|\btwo 2 one\b|\bthree 2 one\b/i],
  ["pregnancy", /\baquanatal\b|\bantenatal\b/i],
];

/**
 * The activity comes from the session name where possible, because operators' groups are broad
 * (Everyone Active files "Public Swimming" under "Family & Public Swimming"). Tags use every field.
 */
export function classify(input: ClassifyInput): Classification {
  const text = [input.name, input.category, input.group, input.audience].filter(Boolean).join(" | ");
  const match =
    ACTIVITY_RULES.find(([, pattern]) => pattern.test(input.name)) ??
    ACTIVITY_RULES.find(([, pattern]) => pattern.test(text));
  const tags = TAG_RULES.filter(([, pattern]) => pattern.test(text)).map(([tag]) => tag);
  return {
    activity: match ? match[0] : "other",
    tags,
    recognised: match !== undefined,
  };
}
