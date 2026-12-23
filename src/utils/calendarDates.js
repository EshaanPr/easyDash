// Check whether an event falls on the given calendar day in the user's time zone
export function isEventOnDay(event, date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const dayStart = new Date(year, month, day);
  const nextDayStart = new Date(year, month, day + 1);
  const eventStart = new Date(event.start_time);
  const eventEnd = new Date(event.end_time);

  const startsOnDay = eventStart >= dayStart && eventStart < nextDayStart;
  // End times are exclusive: an event ending at midnight is not on the next day
  const continuesIntoDay = eventStart < dayStart && eventEnd > dayStart;

  return startsOnDay || continuesIntoDay;
}
