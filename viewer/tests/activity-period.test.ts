import test from "node:test";
import assert from "node:assert/strict";
import { activityPeriod } from "../src/activity-period.ts";

const period = (start?: string, endExclusive?: string) => {
  const { text, exclusiveDate } = activityPeriod({ start, endExclusive });
  return text + (exclusiveDate ? " *" : "");
};
test("dates read as before, a time reads as a time", () => {
  assert.equal(period("2027-02-01", "2027-02-18"), "2027-02-01 → 2027-02-18 *");
  assert.equal(period("2027-02-01T08:00:00", "2027-02-18T16:30:00.000"), "2027-02-01 08:00 → 2027-02-18 16:30");
  assert.equal(period("2027-02-01T08:00", "2027-02-01T08:00:30Z"), "2027-02-01 08:00 → 2027-02-01 08:00:30 UTC");
  assert.equal(period("2027-02-01T08:00:00+01:00", "2027-02-02"), "2027-02-01 08:00 +01:00 → 2027-02-02 *");
});
test("a milestone is one moment, and what is missing or odd is not guessed", () => {
  assert.equal(period("2027-02-01T17:00:00", "2027-02-01T17:00:00"), "2027-02-01 17:00");
  assert.equal(period(undefined, "2027-02-18"), "– → 2027-02-18 *");
  assert.equal(period("2027-02-01"), "2027-02-01 → –");
  assert.equal(period(), "–");
  assert.equal(period("week 5", "week 6T"), "week 5 → week 6T");
});
