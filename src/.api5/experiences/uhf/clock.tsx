// Times of day as the host writes them.

// Minutes since midnight. Across a date boundary the host prefixes the time.
export function clockMinutes(label: string) {
  const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(label.slice(label.lastIndexOf("·") + 1).trim());
  if (!match) return;
  const hour = Number(match[1]), minute = Number(match[2]);
  const period = match[3]?.toLowerCase();
  if (minute > 59 || (period ? hour < 1 || hour > 12 : hour > 23)) return;
  return minute + 60 * (period ? hour % 12 + (period === "pm" ? 12 : 0) : hour);
}

// How far now is past the guide's time, on the device's clock. Unknown on another
// day, which the host names in front of the time.
export function sinceGuideTime(time: string, now = new Date()) {
  const minutes = time.includes("·") ? undefined : clockMinutes(time);
  return minutes === undefined ? undefined : now.getHours() * 60 + now.getMinutes() - minutes;
}
