import { describe, expect, it } from "vitest";
import { formatClock, formatDuration, formatMinutes, parseDuration } from "@/lib/core/time";

describe("parseDuration", () => {
  it.each([
    ["1:32:10", 5530],
    ["32:10", 1930],
    ["0:45:00", 2700],
    ["1h 30m", 5400],
    ["1h30", 5400],
    ["2h", 7200],
    ["1.5h", 5400],
    ["90m", 5400],
    ["45 min", 2700],
    ["90", 5400],
  ])("%s → %i secondi", (input, expected) => {
    expect(parseDuration(input)).toBe(expected);
  });

  it.each(["", "abc", "0:00", "1:75", "-5", "0"])("rifiuta %j", (input) => {
    expect(parseDuration(input)).toBeNull();
  });
});

describe("formattazione", () => {
  it("formatMinutes", () => {
    expect(formatMinutes(0)).toBe("0m");
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(120)).toBe("2h");
    expect(formatMinutes(95)).toBe("1h 35m");
  });
  it("formatDuration arrotonda ai minuti, minimo 1m", () => {
    expect(formatDuration(5530)).toBe("1h 32m");
    expect(formatDuration(20)).toBe("1m");
  });
  it("formatClock", () => {
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(5530)).toBe("1:32:10");
  });
});
