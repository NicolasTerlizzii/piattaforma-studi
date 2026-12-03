import "server-only";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { getProfile, requireUser } from "@/lib/auth";
import { careerSummary, formatDecimal } from "@/lib/core/career";
import { daysBetween, isoDaysAgo, todayInZone } from "@/lib/core/dates";
import { deadlineLevel } from "@/lib/core/deadlines";
import { examProgress, studyMinutes } from "@/lib/core/lessons";
import { addDays, parsePace, type Pace } from "@/lib/core/planner";
import { buildQueue, deckCounts } from "@/lib/core/srs";
import { dailyTotals, studyStreak } from "@/lib/core/stats";
import { formatClock, formatDuration, formatMinutes, parseDuration } from "@/lib/core/time";
import { newCardsDoneToday, startOfDayIso } from "@/lib/flashcards";
import { syncPlans } from "@/lib/plans";
import { resolveExam } from "./resolve";
import type { Proposal } from "./proposals";

type Emit = { tool: (label: string) => void; proposal: (p: Proposal) => void };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const json = (v: unknown): string => JSON.stringify(v) ?? "null";

const describePace = (p: Pace) =>
  p.mode === "lezioni" ? `${p.count} lezioni al giorno` : p.mode === "ore" ? `${formatMinutes(p.minutes)} al giorno` : "automatico (ore di disponibilità)";
const neededLabel = (p: Pace, n: number | null) =>
  n === null ? null : p.mode === "lezioni" ? `${n} lezioni al giorno` : `${formatMinutes(n)} al giorno`;

/** Strumenti dell'assistente: leggono i dati dell'utente (RLS) e preparano proposte da confermare */
export async function buildAssistantTools(emit: Emit) {
  const { supabase } = await requireUser();
  const profile = await getProfile();
  const tz = profile.timezone;
  const today = todayInZone(tz);

  // Esami caricati una volta per richiesta
  const { data: examsData } = await supabase
    .from("exams")
    .select("id, name, code, cfu, year, semester, status, kind, optional, grade, honors, passed_on, speed, coefficient")
    .order("year")
    .order("name");
  const exams = examsData ?? [];

  /** Trova l'esame o restituisce un messaggio per il modello */
  type Exam = (typeof exams)[number];
  const findExam = (query: string): { exam: Exam } | { message: string } => {
    const r = resolveExam(query, exams);
    if ("exam" in r) return { exam: r.exam };
    if ("candidates" in r)
      return { message: json({ errore: "Esame ambiguo: chiedi all'utente quale intende.", candidati: r.candidates.map((e) => e.name) }) };
    return { message: json({ errore: `Nessun esame corrisponde a "${query}".`, esami_disponibili: exams.map((e) => e.name) }) };
  };

  const lessonsOf = async (examId: string) => {
    const { data } = await supabase
      .from("lessons")
      .select("id, title, duration_sec, progress_sec, completed_at, position")
      .eq("exam_id", examId)
      .order("position");
    return (data ?? []).map((l, i) => ({ ...l, n: i + 1 }));
  };

  const esame = z.string().describe("Nome dell'esame, anche abbreviato (es. 'marketing', 'eco politica'), oppure il codice");

  // ───────────── Lettura ─────────────

  const panoramica = betaZodTool({
    name: "panoramica",
    description:
      "Riepilogo della carriera (CFU, media, base di laurea) ed elenco di tutti gli esami con anno, CFU, stato, voto, avanzamento delle videolezioni e prossimo appello. Usalo per domande generali o per orientarti.",
    inputSchema: z.object({}),
    run: async () => {
      emit.tool("Guardo la tua carriera…");
      const [{ data: lessons }, { data: sessions }] = await Promise.all([
        supabase.from("lessons").select("exam_id, duration_sec, progress_sec, completed_at"),
        supabase.from("exam_sessions").select("exam_id, date, is_target, location, start_time").is("outcome", null).gte("date", today).order("date"),
      ]);
      const career = careerSummary(exams, profile.total_cfu);
      return json({
        oggi: today,
        carriera: {
          cfu_acquisiti: career.earnedCfu,
          cfu_totali: career.totalCfu,
          cfu_mancanti: career.missingCfu,
          media: career.average === null ? null : formatDecimal(career.average),
          base_di_laurea: career.base === null ? null : formatDecimal(career.base),
          esami_superati: career.passedCount,
        },
        esami: exams.map((e) => {
          const ls = (lessons ?? []).filter((l) => l.exam_id === e.id);
          const own = (sessions ?? []).filter((s) => s.exam_id === e.id);
          const next = own.find((s) => s.is_target) ?? own[0];
          return {
            nome: e.name,
            codice: e.code,
            anno: e.year,
            cfu: e.cfu,
            tipo: e.kind,
            facoltativo: e.optional || undefined,
            stato: e.status,
            voto: e.grade ? `${e.grade}${e.honors ? " e lode" : ""}` : undefined,
            lezioni: ls.length ? `${ls.filter((l) => l.completed_at).length}/${ls.length} viste` : "nessuna",
            prossimo_appello: next ? `${next.date}${next.is_target ? " (obiettivo)" : ""}` : null,
          };
        }),
      });
    },
  });

  const dettaglioEsame = betaZodTool({
    name: "dettaglio_esame",
    description:
      "Tutto su un esame: videolezioni (viste, a metà, senza durata), durata totale e rimanente, studio stimato con velocità e coefficiente, attività extra, appelli con aula e ora, situazione del piano (se sei in tempo) e flashcard.",
    inputSchema: z.object({ esame }),
    run: async ({ esame: q }) => {
      const f = findExam(q);
      if ("message" in f) return f.message;
      const e = f.exam;
      emit.tool(`Apro ${e.name}…`);
      const [lessons, tasksRes, sessionsRes, cardsRes, plans] = await Promise.all([
        lessonsOf(e.id),
        supabase.from("tasks").select("title, duration_min, completed_at").eq("exam_id", e.id),
        supabase.from("exam_sessions").select("date, start_time, location, is_target, outcome").eq("exam_id", e.id).order("date"),
        supabase.from("flashcards").select("id, state, due_on, created_at").eq("exam_id", e.id),
        syncPlans(),
      ]);
      const p = examProgress(lessons);
      const openTasks = (tasksRes.data ?? []).filter((t) => !t.completed_at);
      const plan = plans.plans.find((x) => x.examId === e.id);
      const speed = Number(e.speed);
      const coefficient = Number(e.coefficient);
      return json({
        nome: e.name,
        codice: e.code,
        cfu: e.cfu,
        anno: e.year,
        semestre: e.semester,
        stato: e.status,
        voto: e.grade ? `${e.grade}${e.honors ? " e lode" : ""}` : null,
        superato_il: e.passed_on,
        velocita_video: speed,
        coefficiente_studio: coefficient,
        lezioni: {
          totali: lessons.length,
          viste: p.completedCount,
          a_meta: lessons.filter((l) => !l.completed_at && l.progress_sec > 0).length,
          senza_durata: p.missingDuration,
          senza_durata_da_vedere: p.missingDurationOpen,
          durata_totale_nota: formatDuration(p.totalSec),
          video_rimanente: formatDuration(p.remainingSec),
          studio_stimato_rimanente: formatMinutes(studyMinutes(p.remainingSec, speed, coefficient)),
          avanzamento: `${Math.round(p.ratio * 100)}%${p.byCount ? " (calcolato sul numero di lezioni, mancano alcune durate)" : ""}`,
        },
        attivita_extra_aperte: openTasks.map((t) => `${t.title} (${t.duration_min ? formatMinutes(t.duration_min) : "senza tempo, fuori dal piano"})`),
        appelli: (sessionsRes.data ?? []).map((s) => ({
          data: s.date,
          tra_giorni: daysBetween(today, s.date),
          ora: s.start_time?.slice(0, 5) ?? null,
          aula: s.location,
          obiettivo: s.is_target || undefined,
          esito: s.outcome,
        })),
        piano: plan
          ? {
              appello_del_piano: plan.examDate,
              pianificati: plan.feasibility ? formatMinutes(plan.feasibility.scheduledMin) : null,
              necessari: plan.feasibility ? formatMinutes(plan.feasibility.requiredMin) : null,
              mancano: plan.feasibility && plan.feasibility.missingMin > 0 ? formatMinutes(plan.feasibility.missingMin) : null,
              in_tempo: plan.feasibility ? plan.feasibility.missingMin === 0 : null,
              giorni_ripasso: plan.reviewDays,
              ritmo: describePace(plan.pace),
              fine_nuove_lezioni: plan.feasibility?.finishDate ?? null,
              ritmo_minimo_per_finire: neededLabel(plan.pace, plan.feasibility?.neededPerDay ?? null),
            }
          : "non è nel piano",
        flashcard: deckCounts(cardsRes.data ?? [], today),
      });
    },
  });

  const lezioni = betaZodTool({
    name: "lezioni",
    description:
      "Elenco delle videolezioni di un esame con numero, titolo, durata, minuto raggiunto e se è vista. Il campo 'n' è il numero da usare nelle proposte di modifica.",
    inputSchema: z.object({
      esame,
      filtro: z.enum(["tutte", "da_vedere", "viste", "senza_durata"]).default("tutte"),
    }),
    run: async ({ esame: q, filtro }) => {
      const f = findExam(q);
      if ("message" in f) return f.message;
      emit.tool(`Leggo le lezioni di ${f.exam.name}…`);
      const all = await lessonsOf(f.exam.id);
      const list = all.filter((l) =>
        filtro === "da_vedere" ? !l.completed_at : filtro === "viste" ? Boolean(l.completed_at) : filtro === "senza_durata" ? l.duration_sec === null : true,
      );
      return json({
        esame: f.exam.name,
        totali_esame: all.length,
        mostrate: Math.min(list.length, 80),
        corrispondenti: list.length,
        lezioni: list.slice(0, 80).map((l) => ({
          n: l.n,
          titolo: l.title,
          durata: l.duration_sec ? formatClock(l.duration_sec) : null,
          minuto_raggiunto: !l.completed_at && l.progress_sec > 0 ? formatClock(l.progress_sec) : undefined,
          vista: Boolean(l.completed_at),
        })),
      });
    },
  });

  const appelli = betaZodTool({
    name: "appelli",
    description: "Date d'appello con aula e ora, per un esame o per tutti, in un intervallo di date (di default da oggi in poi).",
    inputSchema: z.object({
      esame: esame.optional(),
      da: z.string().optional().describe("Data iniziale AAAA-MM-GG"),
      a: z.string().optional().describe("Data finale AAAA-MM-GG"),
    }),
    run: async ({ esame: q, da, a }) => {
      let examId: string | null = null;
      if (q) {
        const f = findExam(q);
        if ("message" in f) return f.message;
        examId = f.exam.id;
      }
      emit.tool("Cerco gli appelli…");
      let query = supabase
        .from("exam_sessions")
        .select("date, start_time, location, is_target, outcome, exam_id")
        .gte("date", da && ISO.test(da) ? da : today)
        .order("date")
        .limit(100);
      if (a && ISO.test(a)) query = query.lte("date", a);
      if (examId) query = query.eq("exam_id", examId);
      const { data } = await query;
      const name = new Map(exams.map((e) => [e.id, e.name]));
      return json({
        oggi: today,
        appelli: (data ?? []).map((s) => ({
          esame: name.get(s.exam_id),
          data: s.date,
          tra_giorni: daysBetween(today, s.date),
          ora: s.start_time?.slice(0, 5) ?? null,
          aula: s.location,
          obiettivo: s.is_target || undefined,
          esito: s.outcome ?? undefined,
        })),
      });
    },
  });

  const piano = betaZodTool({
    name: "piano",
    description: "Piano di studio giorno per giorno (lezioni, attività, ripasso, minuti, fatto/da fare) e, per ogni esame nel piano, se l'utente è in tempo.",
    inputSchema: z.object({
      da: z.string().optional().describe("Data iniziale AAAA-MM-GG (default oggi)"),
      a: z.string().optional().describe("Data finale AAAA-MM-GG (default tra 6 giorni)"),
    }),
    run: async ({ da, a }) => {
      emit.tool("Controllo il piano…");
      const from = da && ISO.test(da) ? da : today;
      const to = a && ISO.test(a) ? a : addDays(from, 6);
      const { plans } = await syncPlans();
      const { data } = await supabase
        .from("plan_items")
        .select("date, kind, minutes, completed_at, start_sec, end_sec, start_time, lesson_id, task_id, lessons(title, exam_id), tasks(title), plans(exam_id, exams(name))")
        .gte("date", from)
        .lte("date", to)
        .order("date")
        .order("position");
      // numero della lezione nell'esame (campo n), utile per spostarla
      const examIds = [...new Set((data ?? []).map((i) => i.plans?.exam_id).filter((x): x is string => Boolean(x)))];
      const { data: allLessons } = examIds.length
        ? await supabase.from("lessons").select("id, exam_id, position").in("exam_id", examIds).order("position")
        : { data: [] };
      const lessonN = new Map<string, number>();
      for (const id of examIds) (allLessons ?? []).filter((l) => l.exam_id === id).forEach((l, idx) => lessonN.set(l.id, idx + 1));
      const days = new Map<string, unknown[]>();
      for (const i of data ?? []) {
        const list = days.get(i.date) ?? [];
        list.push({
          ora: i.start_time?.slice(0, 5) ?? null,
          esame: i.plans?.exams?.name,
          cosa: i.kind === "ripasso" ? "ripasso" : (i.lessons?.title ?? i.tasks?.title),
          lezione_n: i.lesson_id ? lessonN.get(i.lesson_id) : undefined,
          attivita: i.task_id ? i.tasks?.title : undefined,
          minuti: i.minutes,
          video: i.start_sec !== null && i.end_sec !== null ? `${formatClock(i.start_sec)}–${formatClock(i.end_sec)}` : undefined,
          fatto: Boolean(i.completed_at),
        });
        days.set(i.date, list);
      }
      return json({
        oggi: today,
        esami_nel_piano: plans.map((p) => ({
          esame: p.examName,
          appello: p.examDate,
          aula: p.sessionLocation,
          in_tempo: p.feasibility ? p.feasibility.missingMin === 0 : null,
          mancano: p.feasibility && p.feasibility.missingMin > 0 ? formatMinutes(p.feasibility.missingMin) : undefined,
          minuti_in_piu_al_giorno: p.pace.mode === "auto" ? (p.feasibility?.extraPerDay ?? undefined) : undefined,
          ritmo: describePace(p.pace),
          fine_nuove_lezioni: p.feasibility?.finishDate ?? null,
          ritmo_minimo_per_finire: neededLabel(p.pace, p.feasibility?.neededPerDay ?? null),
        })),
        giorni: [...days].map(([date, items]) => ({ data: date, attivita: items })),
      });
    },
  });

  const scadenze = betaZodTool({
    name: "scadenze",
    description: "Scadenze amministrative (tasse, ISEE, borse…) con importo, data e quanti giorni mancano.",
    inputSchema: z.object({ includi_completate: z.boolean().default(false) }),
    run: async ({ includi_completate }) => {
      emit.tool("Guardo le scadenze…");
      let query = supabase.from("deadlines").select("title, category, amount, due_date, completed_on, note").order("due_date");
      if (!includi_completate) query = query.is("completed_on", null);
      const { data } = await query;
      return json({
        oggi: today,
        scadenze: (data ?? []).map((d) => ({
          titolo: d.title,
          categoria: d.category,
          importo_euro: d.amount === null ? null : Number(d.amount),
          scadenza: d.due_date,
          tra_giorni: daysBetween(today, d.due_date),
          stato: deadlineLevel(d.due_date, today, d.completed_on),
          nota: d.note ?? undefined,
        })),
      });
    },
  });

  const statistiche = betaZodTool({
    name: "statistiche",
    description: "Ore di studio registrate col timer: totale per giorno, per esame e giorni consecutivi di studio.",
    inputSchema: z.object({ giorni: z.number().int().min(1).max(90).default(14) }),
    run: async ({ giorni }) => {
      emit.tool("Calcolo le tue ore di studio…");
      const { data } = await supabase.from("study_sessions").select("started_at, duration_sec, exam_id").gte("started_at", isoDaysAgo(giorni + 1));
      const sessions = data ?? [];
      const name = new Map(exams.map((e) => [e.id, e.name]));
      const perExam = new Map<string, number>();
      for (const s of sessions) perExam.set(name.get(s.exam_id ?? "") ?? "studio libero", (perExam.get(name.get(s.exam_id ?? "") ?? "studio libero") ?? 0) + s.duration_sec);
      const days = dailyTotals(sessions, today, tz, giorni);
      return json({
        totale: formatDuration(days.reduce((a, d) => a + d.sec, 0)),
        giorni_consecutivi: studyStreak(sessions, today, tz),
        per_giorno: days.filter((d) => d.sec > 0).map((d) => ({ data: d.date, ore: formatDuration(d.sec) })),
        per_esame: [...perExam].map(([k, v]) => ({ esame: k, ore: formatDuration(v) })),
      });
    },
  });

  const flashcard = betaZodTool({
    name: "flashcard",
    description: "Stato delle flashcard: carte totali, nuove e da ripassare oggi, per esame o per tutti.",
    inputSchema: z.object({ esame: esame.optional() }),
    run: async ({ esame: q }) => {
      emit.tool("Guardo le flashcard…");
      const { data } = await supabase.from("flashcards").select("id, exam_id, state, due_on, created_at");
      const cards = data ?? [];
      const queue = buildQueue(cards, today, profile.flashcards_new_per_day, await newCardsDoneToday(startOfDayIso(today, tz)));
      const target = q ? findExam(q) : null;
      if (target && "message" in target) return target.message;
      const list = target ? exams.filter((e) => e.id === target.exam.id) : exams.filter((e) => cards.some((c) => c.exam_id === e.id));
      return json({
        da_ripassare_oggi_totale: queue.length,
        nuove_al_giorno: profile.flashcards_new_per_day,
        mazzi: list.map((e) => ({
          esame: e.name,
          ...deckCounts(cards.filter((c) => c.exam_id === e.id), today),
          in_coda_oggi: queue.filter((c) => c.exam_id === e.id).length,
        })),
      });
    },
  });

  // ───────────── Proposte (salvate solo dopo conferma) ─────────────

  const PENDING = "Proposta mostrata all'utente con i pulsanti Conferma e Annulla. NON è ancora salvata: dillo in una frase e non ripeterne i dettagli.";
  const newId = () => crypto.randomUUID();

  const proponiSegnaLezioni = betaZodTool({
    name: "proponi_segna_lezioni",
    description:
      "Propone di segnare lezioni come viste, oppure di salvare il minuto raggiunto in UNA lezione. Usa i numeri 'n' dello strumento lezioni. Non salva finché l'utente non conferma.",
    inputSchema: z.object({
      esame,
      numeri: z.array(z.number().int().min(1)).min(1).max(150).describe("Numeri delle lezioni (campo n)"),
      stato: z.enum(["vista", "minuto"]),
      minuto: z.string().optional().describe("Solo con stato 'minuto': minuto raggiunto, es. '42:30' o '1:05:00'"),
    }),
    run: async ({ esame: q, numeri, stato, minuto }) => {
      const f = findExam(q);
      if ("message" in f) return f.message;
      const all = await lessonsOf(f.exam.id);
      const chosen = [...new Set(numeri)].map((n) => all.find((l) => l.n === n)).filter((l): l is (typeof all)[number] => Boolean(l));
      if (!chosen.length) return json({ errore: "Nessuna lezione con questi numeri. Usa prima lo strumento lezioni." });
      let progressSec: number | undefined;
      if (stato === "minuto") {
        if (chosen.length !== 1) return json({ errore: "Il minuto raggiunto si salva per una lezione alla volta." });
        if (!chosen[0].duration_sec) return json({ errore: "Questa lezione non ha la durata: proponi prima di inserirla." });
        const sec = minuto ? parseDuration(minuto) : null;
        if (!sec) return json({ errore: "Minuto non valido: usa il formato 42:30 o 1:05:00." });
        progressSec = Math.min(sec, chosen[0].duration_sec);
      }
      emit.proposal({
        kind: "segna_lezioni",
        id: newId(),
        examId: f.exam.id,
        examName: f.exam.name,
        lessons: chosen.map((l) => ({ id: l.id, title: l.title })),
        mode: stato,
        progressSec,
      });
      return PENDING;
    },
  });

  const proponiDurate = betaZodTool({
    name: "proponi_durate_lezioni",
    description: "Propone di inserire o correggere la durata di una o più videolezioni (numeri 'n' dello strumento lezioni). Non salva finché l'utente non conferma.",
    inputSchema: z.object({
      esame,
      durate: z
        .array(z.object({ numero: z.number().int().min(1), durata: z.string().describe("es. '1:32:10', '45:20', '90m', '1h 30m'") }))
        .min(1)
        .max(150),
    }),
    run: async ({ esame: q, durate }) => {
      const f = findExam(q);
      if ("message" in f) return f.message;
      const all = await lessonsOf(f.exam.id);
      const items: { id: string; title: string; durationSec: number }[] = [];
      const bad: string[] = [];
      for (const d of durate) {
        const l = all.find((x) => x.n === d.numero);
        const sec = parseDuration(d.durata);
        if (!l || !sec || sec > 86400) bad.push(`n. ${d.numero} (${d.durata})`);
        else items.push({ id: l.id, title: l.title, durationSec: sec });
      }
      if (!items.length) return json({ errore: `Durate non valide: ${bad.join(", ")}` });
      emit.proposal({ kind: "durate", id: newId(), examId: f.exam.id, examName: f.exam.name, items });
      return bad.length ? `${PENDING} Scartate perché non valide: ${bad.join(", ")}.` : PENDING;
    },
  });

  const proponiAppello = betaZodTool({
    name: "proponi_appello_obiettivo",
    description: "Propone di scegliere un appello come obiettivo (⭐) per un esame. La data deve essere quella di un appello esistente.",
    inputSchema: z.object({ esame, data: z.string().describe("Data dell'appello AAAA-MM-GG") }),
    run: async ({ esame: q, data }) => {
      const f = findExam(q);
      if ("message" in f) return f.message;
      const { data: sessions } = await supabase.from("exam_sessions").select("id, date, location").eq("exam_id", f.exam.id).is("outcome", null).gte("date", today);
      const s = (sessions ?? []).find((x) => x.date === data);
      if (!s) return json({ errore: "Non c'è un appello futuro in quella data.", appelli_disponibili: (sessions ?? []).map((x) => x.date) });
      emit.proposal({ kind: "appello_obiettivo", id: newId(), examId: f.exam.id, examName: f.exam.name, sessionId: s.id, date: s.date, location: s.location });
      return PENDING;
    },
  });

  const proponiPiano = betaZodTool({
    name: "proponi_aggiungi_al_piano",
    description: "Propone di aggiungere un esame al pianificatore, che distribuirà le lezioni fino all'appello.",
    inputSchema: z.object({ esame }),
    run: async ({ esame: q }) => {
      const f = findExam(q);
      if ("message" in f) return f.message;
      const { data: existing } = await supabase.from("plans").select("id").eq("exam_id", f.exam.id).eq("active", true).maybeSingle();
      if (existing) return json({ errore: `${f.exam.name} è già nel piano.` });
      emit.proposal({ kind: "aggiungi_piano", id: newId(), examId: f.exam.id, examName: f.exam.name });
      return PENDING;
    },
  });

  const proponiFlashcard = betaZodTool({
    name: "proponi_flashcard",
    description:
      "Propone nuove flashcard per un esame (eventualmente legate a una lezione, numero 'n'). Scrivi tu le carte: brevi, una sola idea ciascuna, formule in $…$. Se l'utente non ha fornito appunti, basale su conoscenze standard dell'argomento. Non salva finché l'utente non conferma.",
    inputSchema: z.object({
      esame,
      numero_lezione: z.number().int().min(1).optional(),
      carte: z
        .array(z.object({ domanda: z.string().min(1).max(1000), risposta: z.string().min(1).max(2000) }))
        .min(1)
        .max(40),
    }),
    run: async ({ esame: q, numero_lezione, carte }) => {
      const f = findExam(q);
      if ("message" in f) return f.message;
      let lesson: { id: string; title: string } | null = null;
      if (numero_lezione) {
        const l = (await lessonsOf(f.exam.id)).find((x) => x.n === numero_lezione);
        if (l) lesson = { id: l.id, title: l.title };
      }
      emit.proposal({
        kind: "flashcard",
        id: newId(),
        examId: f.exam.id,
        examName: f.exam.name,
        lessonId: lesson?.id ?? null,
        lessonTitle: lesson?.title ?? null,
        cards: carte.map((c) => ({ front: c.domanda.trim(), back: c.risposta.trim() })),
      });
      return PENDING;
    },
  });


  const eventi = betaZodTool({
    name: "eventi",
    description: "Eventi del calendario creati nell'app: sessioni di studio extra, promemoria e impegni, con id (serve per eliminarli).",
    inputSchema: z.object({
      da: z.string().optional().describe("Data iniziale AAAA-MM-GG (default oggi)"),
      a: z.string().optional().describe("Data finale AAAA-MM-GG (default tra 30 giorni)"),
    }),
    run: async ({ da, a }) => {
      emit.tool("Guardo il calendario…");
      const from = da && ISO.test(da) ? da : today;
      const to = a && ISO.test(a) ? a : addDays(from, 30);
      const { data } = await supabase
        .from("calendar_events")
        .select("id, kind, title, date, start_time, end_time, alarm_minutes, note, exams(name)")
        .gte("date", from)
        .lte("date", to)
        .order("date");
      return json({
        eventi: (data ?? []).map((e) => ({
          id: e.id,
          tipo: e.kind,
          titolo: e.title,
          data: e.date,
          ora: e.start_time ? `${e.start_time.slice(0, 5)}${e.end_time ? `–${e.end_time.slice(0, 5)}` : ""}` : "tutto il giorno",
          esame: e.exams?.name ?? undefined,
          avviso_minuti_prima: e.alarm_minutes ?? undefined,
          nota: e.note ?? undefined,
        })),
      });
    },
  });

  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  const ora = z.string().describe("Ora nel formato HH:MM, 24 ore (es. 09:30)");

  const proponiSposta = betaZodTool({
    name: "proponi_sposta_attivita",
    description:
      "Propone di spostare una lezione (numero 'n', vedi strumenti piano o lezioni) o un'attività extra a un altro giorno, da domani in poi. Quel giorno avrà la precedenza e il resto del piano si ricalcola. Per 'oggi salto tutto' usa invece proponi_giorno_libero.",
    inputSchema: z.object({
      esame,
      numero_lezione: z.number().int().min(1).optional(),
      attivita: z.string().optional().describe("Titolo (anche parziale) dell'attività extra, se non è una lezione"),
      data: z.string().describe("Nuova data AAAA-MM-GG, da domani in poi"),
    }),
    run: async ({ esame: q, numero_lezione, attivita, data }) => {
      const f = findExam(q);
      if ("message" in f) return f.message;
      if (!ISO.test(data) || data <= today) return json({ errore: "La nuova data deve essere da domani in poi." });
      if (numero_lezione) {
        const l = (await lessonsOf(f.exam.id)).find((x) => x.n === numero_lezione);
        if (!l) return json({ errore: "Lezione non trovata: usa lo strumento lezioni o piano per il numero." });
        if (l.completed_at) return json({ errore: "Questa lezione è già vista." });
        emit.proposal({ kind: "sposta", id: newId(), examId: f.exam.id, examName: f.exam.name, lessonId: l.id, taskId: null, title: l.title, date: data });
        return PENDING;
      }
      if (attivita) {
        const { data: tasks } = await supabase.from("tasks").select("id, title").eq("exam_id", f.exam.id).is("completed_at", null);
        const t = (tasks ?? []).find((x) => x.title.toLowerCase().includes(attivita.toLowerCase()));
        if (!t) return json({ errore: "Attività non trovata.", attivita_aperte: (tasks ?? []).map((x) => x.title) });
        emit.proposal({ kind: "sposta", id: newId(), examId: f.exam.id, examName: f.exam.name, lessonId: null, taskId: t.id, title: t.title, date: data });
        return PENDING;
      }
      return json({ errore: "Indica il numero della lezione o il titolo dell'attività." });
    },
  });

  const proponiGiornoLibero = betaZodTool({
    name: "proponi_giorno_libero",
    description:
      "Propone di cambiare le ore di studio di un giorno: 0 ore = giorno libero (es. 'oggi salto tutto'), oppure meno ore o un orario d'inizio diverso. Il piano ridistribuisce il resto nei giorni seguenti.",
    inputSchema: z.object({
      data: z.string().describe("AAAA-MM-GG"),
      ore: z.number().min(0).max(24).default(0).describe("Ore disponibili quel giorno (0 = libero)"),
      dalle: ora.optional().describe("Ora d'inizio dello studio quel giorno, se cambia"),
    }),
    run: async ({ data, ore, dalle }) => {
      if (!ISO.test(data) || data < today) return json({ errore: "Data non valida (da oggi in poi)." });
      if (dalle && !TIME.test(dalle)) return json({ errore: "Ora non valida, usa HH:MM." });
      emit.proposal({ kind: "giorno_libero", id: newId(), date: data, minutes: Math.round(ore * 60), startTime: dalle ?? null });
      return PENDING;
    },
  });

  const proponiEvento = betaZodTool({
    name: "proponi_evento",
    description:
      "Propone di aggiungere al calendario dell'utente (sincronizzato con il Calendario Apple) una sessione di studio extra, un promemoria o un impegno. Senza ora = tutto il giorno. avviso_minuti = quanti minuti prima avvisare (per eventi di tutto il giorno l'avviso è riferito alle 9:00).",
    inputSchema: z.object({
      tipo: z.enum(["studio", "promemoria", "impegno"]),
      titolo: z.string().min(1).max(200),
      data: z.string().describe("AAAA-MM-GG"),
      ora_inizio: ora.optional(),
      ora_fine: ora.optional(),
      esame: esame.optional(),
      avviso_minuti: z.number().int().min(0).max(20160).optional().describe("Minuti prima dell'evento; ometti per nessun avviso"),
      nota: z.string().max(1000).optional(),
    }),
    run: async ({ tipo, titolo, data, ora_inizio, ora_fine, esame: q, avviso_minuti, nota }) => {
      if (!ISO.test(data) || data < today) return json({ errore: "Data non valida (da oggi in poi)." });
      if ((ora_inizio && !TIME.test(ora_inizio)) || (ora_fine && !TIME.test(ora_fine))) return json({ errore: "Ora non valida, usa HH:MM." });
      if (ora_fine && (!ora_inizio || ora_fine <= ora_inizio)) return json({ errore: "L'ora di fine deve essere dopo l'inizio." });
      let exam: { id: string; name: string } | null = null;
      if (q) {
        const f = findExam(q);
        if ("message" in f) return f.message;
        exam = f.exam;
      }
      emit.proposal({
        kind: "evento",
        id: newId(),
        eventKind: tipo,
        title: titolo.trim(),
        date: data,
        startTime: ora_inizio ?? null,
        endTime: ora_fine ?? null,
        alarmMinutes: avviso_minuti ?? null,
        note: nota?.trim() || null,
        examId: exam?.id ?? null,
        examName: exam?.name ?? null,
      });
      return PENDING;
    },
  });

  const proponiAppelloNuovo = betaZodTool({
    name: "proponi_appello",
    description: "Propone di aggiungere una data d'appello a un esame (compare nel calendario con avvisi).",
    inputSchema: z.object({ esame, data: z.string().describe("AAAA-MM-GG"), ora: ora.optional(), aula: z.string().max(120).optional() }),
    run: async ({ esame: q, data, ora: time, aula }) => {
      const f = findExam(q);
      if ("message" in f) return f.message;
      if (!ISO.test(data)) return json({ errore: "Data non valida." });
      if (time && !TIME.test(time)) return json({ errore: "Ora non valida, usa HH:MM." });
      emit.proposal({ kind: "appello", id: newId(), examId: f.exam.id, examName: f.exam.name, date: data, startTime: time ?? null, location: aula?.trim() || null });
      return PENDING;
    },
  });

  const proponiEliminaEvento = betaZodTool({
    name: "proponi_elimina_evento",
    description: "Propone di eliminare un evento del calendario (usa l'id dallo strumento eventi).",
    inputSchema: z.object({ evento_id: z.string() }),
    run: async ({ evento_id }) => {
      const { data } = await supabase.from("calendar_events").select("id, title, date").eq("id", evento_id).maybeSingle();
      if (!data) return json({ errore: "Evento non trovato: usa prima lo strumento eventi." });
      emit.proposal({ kind: "elimina_evento", id: newId(), eventId: data.id, title: data.title, date: data.date });
      return PENDING;
    },
  });

  const proponiInCalendario = betaZodTool({
    name: "proponi_in_calendario",
    description:
      "Propone di mettere (o togliere) nel Calendario Apple collegato un appello, una scadenza o un giorno del piano di studio. Di default il calendario contiene solo ciò che l'utente sceglie.",
    inputSchema: z.object({
      tipo: z.enum(["appello", "scadenza", "giorno"]),
      data: z.string().describe("AAAA-MM-GG: data dell'appello, della scadenza o del giorno del piano"),
      esame: esame.optional().describe("Per tipo appello: l'esame"),
      titolo_scadenza: z.string().optional().describe("Per tipo scadenza: titolo anche parziale"),
      metti: z.boolean().default(true).describe("true = metti in calendario, false = togli"),
    }),
    run: async ({ tipo, data, esame: q, titolo_scadenza, metti }) => {
      if (!ISO.test(data)) return json({ errore: "Data non valida." });
      if (tipo === "giorno") {
        emit.proposal({ kind: "in_calendario", id: newId(), target: "giorno", refId: null, label: `lo studio del ${data}`, date: data, on: metti });
        return PENDING;
      }
      if (tipo === "appello") {
        if (!q) return json({ errore: "Indica l'esame." });
        const f = findExam(q);
        if ("message" in f) return f.message;
        const { data: s } = await supabase.from("exam_sessions").select("id, date, location").eq("exam_id", f.exam.id).eq("date", data).maybeSingle();
        if (!s) return json({ errore: "Nessun appello in quella data: usa lo strumento appelli." });
        emit.proposal({ kind: "in_calendario", id: newId(), target: "appello", refId: s.id, label: `l'appello di ${f.exam.name} del ${data}`, date: data, on: metti });
        return PENDING;
      }
      const { data: ds } = await supabase.from("deadlines").select("id, title, due_date").eq("due_date", data);
      const d = (ds ?? []).find((x) => !titolo_scadenza || x.title.toLowerCase().includes(titolo_scadenza.toLowerCase())) ?? null;
      if (!d) return json({ errore: "Nessuna scadenza in quella data: usa lo strumento scadenze." });
      emit.proposal({ kind: "in_calendario", id: newId(), target: "scadenza", refId: d.id, label: `la scadenza "${d.title}"`, date: data, on: metti });
      return PENDING;
    },
  });

  const proponiRitmo = betaZodTool({
    name: "proponi_ritmo",
    description:
      "Propone il ritmo di studio di un esame nel piano: 'lezioni' = N lezioni intere al giorno, 'ore' = N minuti al giorno, 'automatico' = usa le ore di disponibilità. Vale nei giorni di studio (non di riposo). L'esame deve essere nel piano.",
    inputSchema: z.object({
      esame,
      tipo: z.enum(["automatico", "lezioni", "ore"]),
      valore: z.number().int().optional().describe("Per 'lezioni': quante (1–20). Per 'ore': minuti al giorno, multipli di 15 (es. 90 = 1h 30m)"),
    }),
    run: async ({ esame: q, tipo, valore }) => {
      const f = findExam(q);
      if ("message" in f) return f.message;
      const { data: plan } = await supabase.from("plans").select("id").eq("exam_id", f.exam.id).eq("active", true).maybeSingle();
      if (!plan) return json({ errore: `${f.exam.name} non è nel piano: proponi prima di aggiungerlo (proponi_aggiungi_al_piano).` });
      const mode = tipo === "automatico" ? "auto" : tipo;
      const checked = parsePace(mode, valore);
      if (!checked.ok) return json({ errore: checked.error });
      emit.proposal({ kind: "ritmo", id: newId(), examId: f.exam.id, examName: f.exam.name, planId: plan.id, paceMode: checked.pace_mode, paceValue: checked.pace_value });
      return PENDING;
    },
  });

  return {
    today,
    profile,
    exams,
    tools: [
      panoramica,
      dettaglioEsame,
      lezioni,
      appelli,
      piano,
      scadenze,
      statistiche,
      flashcard,
      eventi,
      proponiSegnaLezioni,
      proponiDurate,
      proponiAppello,
      proponiPiano,
      proponiFlashcard,
      proponiSposta,
      proponiGiornoLibero,
      proponiEvento,
      proponiAppelloNuovo,
      proponiEliminaEvento,
      proponiInCalendario,
      proponiRitmo,
    ],
  };
}
