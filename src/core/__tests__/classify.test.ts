import { describe, expect, it } from "vitest";
import { classify } from "../classify.ts";

const ea = (name: string, group: string, audience = "Everyone Welcome", category = "Swimming Timetable") =>
  classify({ name, category, group, audience });

describe("classify", () => {
  it.each([
    ["Public Swimming", "Family & Public Swimming", "Everyone Welcome", "general-swim", []],
    ["Family Swimming", "Family & Public Swimming", "Everyone Welcome", "family-swim", []],
    ["Under 5's Fun Swimming", "Family & Public Swimming", "Everyone Welcome", "family-swim", ["under-5s"]],
    ["Lane Swimming in Slow Lanes", "Family & Public Swimming", "Everyone Welcome", "lane-swim", ["lane-slow"]],
    ["Lane Swimming in Fast Lanes", "Family & Public Swimming", "Everyone Welcome", "lane-swim", ["lane-fast"]],
    ["Adult Swimming", "Adult Swimming", "Adults Only", "general-swim", ["adults"]],
    ["Inclusive Quiet Adult Swimming", "Adult Swimming", "Adults Only", "general-swim", ["adults", "quiet", "inclusive"]],
    ["Senior Swimming", "Adult Swimming", "Those aged 50 and Over", "general-swim", ["adults", "over-50s"]],
    ["Womens Swimming", "Adult Swimming", "Women Only", "general-swim", ["adults", "women-only"]],
    ["Disability Swimming", "Specialities", "Everyone Welcome", "general-swim", ["disability"]],
    ["Good Boost Aquanatal", "Specialities", "Women Only", "aqua-fitness", ["women-only", "pregnancy"]],
    ["Masters Swimming Coached Session", "Specialities", "Adults Only", "club", ["adults"]],
  ])("%s → %s", (name, group, audience, activity, tags) => {
    const c = ea(name, group, audience);
    expect(c.activity).toBe(activity);
    expect(c.tags).toEqual(tags);
    expect(c.recognised).toBe(true);
  });

  it("classifies lessons and water workouts", () => {
    expect(ea("Stage 4 Swimming Lessons", "Junior Swimming Lessons", "Juniors Only", "Swimming Lessons").activity).toBe("lessons");
    expect(ea("Adult Beginner - Be Water Confident", "Adult Swimming Lessons", "Adults Only", "Swimming Lessons").activity).toBe("lessons");
    expect(ea("Virtual Hydrohex Power", "Water Workouts", "Adults Only", "Group Exercise Classes").activity).toBe("aqua-fitness");
  });

  it("does not tag women's sessions as men-only", () => {
    expect(ea("Womens Swimming", "Adult Swimming", "Women Only").tags).not.toContain("men-only");
    expect(ea("Mens Swimming", "Adult Swimming", "Men Only").tags).toContain("men-only");
  });

  it("reports sessions no rule recognises", () => {
    expect(classify({ name: "Hydro Therapy", category: null, group: null, audience: null })).toEqual({
      activity: "other",
      tags: [],
      recognised: false,
    });
  });
});
