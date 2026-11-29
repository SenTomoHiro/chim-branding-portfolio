import { expect, it } from "vitest";
import catalog from "../../data/corridor.json";
import { timelineForView, validateTimeline, type Timeline } from "../../lib/timeline";

it("keeps legacy groups visible by default and drops empty years only from the home view", () => {
  const legacy: Timeline = structuredClone(catalog);
  delete legacy.aboutStartYear;
  expect(() => validateTimeline(legacy)).not.toThrow();
  const initial = timelineForView(legacy, "home");
  expect(initial.flatMap(row => row.groups)).toHaveLength(10);
  expect(timelineForView(legacy, "about")[0].year).toBe(2018);

  const hiddenYear = legacy.years.find(row => row.year === 2021)!;
  hiddenYear.groups[0].cases[0].home = false;
  expect(timelineForView(legacy, "home").map(row => row.year)).toEqual(initial.map(row => row.year).filter(year => year !== 2021));
  expect(timelineForView(legacy, "about").find(row => row.year === 2021)).toEqual(hiddenYear);
  expect(() => validateTimeline({ ...legacy, aboutStartYear: 1.5 })).toThrow("有效的关于页起始年份");
});
