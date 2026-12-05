import { describe, expect, it } from "vitest";
import { cleanText, structureRule, toRule } from "../rules.ts";

describe("structureRule", () => {
  it("reads Everyone Active's under-8s supervision rule", () => {
    expect(
      structureRule(
        "Children under the age of 8 years must be supervised by their parent, or adult aged 18 or over (with a maximum of 2 children to 1 supervisor in the swimming pool water)",
      ),
    ).toEqual({ type: "supervision-ratio", underAge: 8, adultMinAge: 18, childrenPerAdult: 2 });
  });

  it.each([
    ["Customer is likely to do the majority of swimming breaststroke, and likely to take over 45 seconds to complete 25 metres", 45, null],
    ["This lane will be for customers who undertake a variety of strokes and will regularly complete 25 metres in 30-45 seconds", 30, 45],
    ["Customer will spend most of their session swimming front crawl, and on average will complete 25 metres in under 30 seconds", null, 30],
  ])("reads lane speed from %s", (text, min, max) => {
    expect(structureRule(text)).toEqual({ type: "lane-speed", minSecondsPer25m: min, maxSecondsPer25m: max });
  });

  it("leaves unknown rules as text only", () => {
    expect(structureRule("swim nappies must be worn by children who are not toilet trained")).toBeNull();
  });
});

describe("toRule", () => {
  it("cleans HTML and keeps the operator as the source", () => {
    expect(toRule({ label: "Info", text: "About <a href='x'>swimming</a>&nbsp; here" })).toEqual({
      label: "Info",
      text: "About swimming here",
      source: "operator",
      structured: null,
    });
    expect(cleanText("It`s fine")).toBe("It's fine");
  });
});
