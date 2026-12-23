import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import Calendar from "../../components/Calendar/Calendar";
import sqlite from "../../services/sqlite";

vi.mock("../../services/sqlite");

const originalTZ = process.env.TZ;

// Render January 2026 and return the day numbers of the cells showing the event
const daysShowing = async (timeZone, start_time, end_time) => {
  process.env.TZ = timeZone;
  vi.setSystemTime(new Date(2026, 0, 10, 12));
  sqlite.getCalendarEvents.mockResolvedValue([
    { id: 1, title: "Dinner", start_time, end_time },
  ]);

  render(<Calendar />);

  const chips = await screen.findAllByText("Dinner");
  return chips.map((chip) =>
    Number(chip.closest(".MuiGrid-item").querySelector("p").textContent),
  );
};

describe("Calendar event placement", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalTZ === undefined) delete process.env.TZ;
    else process.env.TZ = originalTZ;
  });

  it("runs in the time zone each test asks for", () => {
    process.env.TZ = "America/New_York";
    expect(new Date(2026, 0, 15).getTimezoneOffset()).toBe(300);
    process.env.TZ = "Asia/Kolkata";
    expect(new Date(2026, 0, 15).getTimezoneOffset()).toBe(-330);
  });

  it.each([
    [
      "an evening event west of UTC",
      "America/New_York",
      "2026-01-15T20:00:00.000-05:00",
      "2026-01-15T21:00:00.000-05:00",
      [15],
    ],
    [
      "an early morning event east of UTC",
      "Asia/Kolkata",
      "2026-01-15T02:00:00.000+05:30",
      "2026-01-15T03:00:00.000+05:30",
      [15],
    ],
    [
      "a daytime event east of UTC",
      "Asia/Kolkata",
      "2026-01-15T12:00:00.000+05:30",
      "2026-01-15T13:00:00.000+05:30",
      [15],
    ],
    [
      "an event stored in UTC",
      "America/New_York",
      "2026-01-16T01:00:00.000Z",
      "2026-01-16T02:00:00.000Z",
      [15],
    ],
    [
      "an all-day event created in the app",
      "America/New_York",
      "2026-01-15T00:00:00.000-05:00",
      "2026-01-15T23:59:00.000-05:00",
      [15],
    ],
    [
      "an event ending at midnight",
      "America/New_York",
      "2026-01-15T20:00:00.000-05:00",
      "2026-01-16T00:00:00.000-05:00",
      [15],
    ],
    [
      "an event with no duration at midnight",
      "America/New_York",
      "2026-01-15T00:00:00.000-05:00",
      "2026-01-15T00:00:00.000-05:00",
      [15],
    ],
    [
      "an event spanning several days",
      "America/New_York",
      "2026-01-15T20:00:00.000-05:00",
      "2026-01-17T10:00:00.000-05:00",
      [15, 16, 17],
    ],
  ])("shows %s on the right days (%s)", async (_, zone, start, end, days) => {
    expect(await daysShowing(zone, start, end)).toEqual(days);
  });
});
