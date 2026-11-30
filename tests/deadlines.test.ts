import { describe, expect, it } from "vitest";
import { deadlineLevel, notificationDue, parseDeadlineForm } from "@/lib/core/deadlines";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  Object.entries(o).forEach(([k, v]) => f.set(k, v));
  return f;
};

describe("scadenze", () => {
  it("livelli", () => {
    expect(deadlineLevel("2026-12-01", "2026-12-02", null)).toBe("scaduta");
    expect(deadlineLevel("2026-12-09", "2026-12-02", null)).toBe("urgente");
    expect(deadlineLevel("2027-01-01", "2026-12-02", null)).toBe("vicina");
    expect(deadlineLevel("2027-02-01", "2026-12-02", null)).toBe("ok");
    expect(deadlineLevel("2026-12-01", "2026-12-02", "2026-11-30")).toBe("completata");
  });

  it("avviso a 30 giorni, poi a 7, una volta sola", () => {
    const none = new Set<"d30" | "d7">();
    expect(notificationDue("2027-01-01", "2026-11-30", null, none)).toBeNull(); // 32 giorni
    expect(notificationDue("2026-12-30", "2026-11-30", null, none)).toEqual({ send: "d30", record: ["d30"] });
    expect(notificationDue("2026-12-15", "2026-11-30", null, new Set(["d30"]))).toBeNull();
    expect(notificationDue("2026-12-07", "2026-11-30", null, new Set(["d30"]))).toEqual({ send: "d7", record: ["d7"] });
    expect(notificationDue("2026-12-07", "2026-12-01", null, new Set(["d30", "d7"]))).toBeNull();
  });

  it("creata a meno di 7 giorni: solo l'avviso dei 7", () => {
    expect(notificationDue("2026-12-03", "2026-11-30", null, new Set())).toEqual({ send: "d7", record: ["d7", "d30"] });
  });

  it("niente avvisi se completata o scaduta", () => {
    expect(notificationDue("2026-12-03", "2026-11-30", "2026-11-29", new Set())).toBeNull();
    expect(notificationDue("2026-11-29", "2026-11-30", null, new Set())).toBeNull();
  });

  it("modulo", () => {
    const ok = parseDeadlineForm(fd({ title: "Seconda rata", category: "tassa", amount: "1.250,50", due_date: "2027-03-31" }));
    expect(ok).toEqual({ ok: true, value: { title: "Seconda rata", category: "tassa", amount: 1250.5, due_date: "2027-03-31", payment_url: null, note: null } });
    expect(parseDeadlineForm(fd({ title: "", category: "tassa", due_date: "2027-03-31" })).ok).toBe(false);
    expect(parseDeadlineForm(fd({ title: "x", category: "tassa", due_date: "" })).ok).toBe(false);
    expect(parseDeadlineForm(fd({ title: "x", category: "tassa", due_date: "2027-03-31", payment_url: "javascript:alert(1)" })).ok).toBe(false);
  });
});
