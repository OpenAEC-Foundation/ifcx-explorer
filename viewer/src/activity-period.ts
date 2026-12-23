/** "2027-01-04T08:00:00" reads as "2027-01-04 08:00"; a date stays as it is. */
function readable(value: string): string {
  const [, date, time, seconds, zone] =
    /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)(?::(\d\d)(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$/.exec(value) ?? [];
  if (!date) return value;
  return `${date} ${time}${seconds && seconds !== "00" ? ":" + seconds : ""}${zone ? (zone === "Z" ? " UTC" : " " + zone) : ""}`;
}
/** Only an end without a time needs the remark that the day itself is not included. */
export function activityPeriod(activity: { start?: string; endExclusive?: string }) {
  const start = activity.start ? readable(activity.start) : "–";
  const end = activity.endExclusive ? readable(activity.endExclusive) : "–";
  return {
    text: start === end ? start : `${start} → ${end}`,
    exclusiveDate: !!activity.endExclusive && !activity.endExclusive.includes("T"),
  };
}
