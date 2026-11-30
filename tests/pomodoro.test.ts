import { describe, expect, it } from "vitest";
import { displayMs, initialTimer, pauseTimer, skipPhase, startTimer, tickTimer, workedMs } from "@/lib/core/pomodoro";

const cfg = { work: 25, short: 5, long: 15, every: 2 };
const MIN = 60_000;

describe("pomodoro", () => {
  it("conta il tempo dai timestamp e mette in pausa", () => {
    let s = startTimer(initialTimer("pomodoro", cfg), 0);
    expect(displayMs(s, 10 * MIN)).toBe(15 * MIN);
    s = pauseTimer(s, 10 * MIN);
    expect(displayMs(s, 99 * MIN)).toBe(15 * MIN);
    expect(workedMs(s, 99 * MIN)).toBe(10 * MIN);
    s = startTimer(s, 100 * MIN);
    expect(s.phaseEndsAt).toBe(115 * MIN);
  });

  it("recupera più fasi dopo che la pagina è rimasta chiusa", () => {
    const s = startTimer(initialTimer("pomodoro", cfg), 0);
    const { state, events } = tickTimer(s, cfg, 40 * MIN);
    expect(events.map((e) => e.phaseEnded)).toEqual(["work", "short"]);
    expect(state.phase).toBe("work");
    expect(state.status).toBe("paused");
    expect(state.pomodoros).toBe(1);
    expect(workedMs(state, 40 * MIN)).toBe(25 * MIN);
  });

  it("pausa lunga ogni N pomodori", () => {
    let s = startTimer(initialTimer("pomodoro", cfg), 0);
    s = tickTimer(s, cfg, 30 * MIN).state; // 1° pomodoro + pausa breve
    s = startTimer(s, 30 * MIN);
    const r = tickTimer(s, cfg, 56 * MIN);
    expect(r.events[0].next).toBe("long");
    expect(r.state.phase).toBe("long");
    expect(r.state.status).toBe("running");
  });

  it("saltare lo studio non conta il pomodoro", () => {
    const s = skipPhase(startTimer(initialTimer("pomodoro", cfg), 0), cfg, 10 * MIN);
    expect(s.phase).toBe("short");
    expect(s.pomodoros).toBe(0);
    expect(workedMs(s, 12 * MIN)).toBe(10 * MIN);
  });

  it("cronometro libero", () => {
    const s = startTimer(initialTimer("libero", cfg), 1000);
    expect(displayMs(s, 1000 + 5 * MIN)).toBe(5 * MIN);
    expect(tickTimer(s, cfg, 999 * MIN).events).toEqual([]);
  });
});
