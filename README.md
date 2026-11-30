# Piattaforma Studi

Web app per organizzare il percorso universitario: esami e videolezioni, pianificatore verso l'appello,
timer pomodoro e scadenze amministrative con notifiche.

## Stack
- Next.js 16 (App Router, `proxy.ts`), TypeScript, Tailwind CSS 4
- Supabase: Postgres con RLS, Auth, Storage (bucket privato `allegati`)
- Vitest per la logica pura in `lib/core/`

## Avvio in locale
```bash
cp .env.example .env.local   # inserisci URL e chiave pubblica di Supabase
npm install
npm run dev
```

## Comandi
- `npm test` – test della logica (`tests/`)
- `npm run typecheck` – controllo dei tipi
- `npm run lint` – ESLint
- `npm run build` – build di produzione

## Database
Le migrazioni sono in `supabase/migrations/`. Dopo ogni modifica allo schema rigenera
`lib/database.types.ts`.

## Struttura
- `app/(auth)` – accesso e registrazione
- `app/benvenuto` – configurazione iniziale
- `app/(app)` – Home, Esami, Pianificatore, Timer, Scadenze, Impostazioni
- `components/ui` – design system (schede neon, pulsanti a pillola, barre di avanzamento)
- `lib/core` – logica pura e testata (durate, date, validazione)
