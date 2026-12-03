// Generato da Supabase (generate_typescript_types). Non modificare a mano:
// rigenera dopo ogni migrazione.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      calendar_plan_days: {
        Row: { date: string; user_id: string }
        Insert: { date: string; user_id?: string }
        Update: { date?: string; user_id?: string }
        Relationships: []
      }
      calendar_events: {
        Row: {
          alarm_minutes: number | null
          created_at: string
          created_by: string
          date: string
          end_time: string | null
          exam_id: string | null
          id: string
          kind: Database["public"]["Enums"]["event_kind"]
          note: string | null
          start_time: string | null
          title: string
          user_id: string
        }
        Insert: {
          alarm_minutes?: number | null
          created_at?: string
          created_by?: string
          date: string
          end_time?: string | null
          exam_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["event_kind"]
          note?: string | null
          start_time?: string | null
          title: string
          user_id?: string
        }
        Update: {
          alarm_minutes?: number | null
          created_at?: string
          created_by?: string
          date?: string
          end_time?: string | null
          exam_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["event_kind"]
          note?: string | null
          start_time?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_exam_id_user_id_fkey"
            columns: ["exam_id", "user_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      plan_pins: {
        Row: {
          created_at: string
          id: string
          lesson_id: string | null
          pinned_on: string
          task_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          lesson_id?: string | null
          pinned_on: string
          task_id?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          lesson_id?: string | null
          pinned_on?: string
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_pins_lesson_id_user_id_fkey"
            columns: ["lesson_id", "user_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "plan_pins_task_id_user_id_fkey"
            columns: ["task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      assistant_usage: {
        Row: {
          cache_read_tokens: number
          cache_write_tokens: number
          created_at: string
          id: string
          input_tokens: number
          output_tokens: number
          tool_calls: number
          user_id: string
        }
        Insert: {
          cache_read_tokens?: number
          cache_write_tokens?: number
          created_at?: string
          id?: string
          input_tokens?: number
          output_tokens?: number
          tool_calls?: number
          user_id?: string
        }
        Update: {
          cache_read_tokens?: number
          cache_write_tokens?: number
          created_at?: string
          id?: string
          input_tokens?: number
          output_tokens?: number
          tool_calls?: number
          user_id?: string
        }
        Relationships: []
      }
      availability: {
        Row: {
          start_time: string
          minutes: number
          user_id: string
          weekday: number
        }
        Insert: {
          start_time?: string
          minutes?: number
          user_id?: string
          weekday: number
        }
        Update: {
          start_time?: string
          minutes?: number
          user_id?: string
          weekday?: number
        }
        Relationships: []
      }
      availability_exceptions: {
        Row: {
          start_time: string | null
          date: string
          id: string
          minutes: number
          note: string | null
          user_id: string
        }
        Insert: {
          start_time?: string | null
          date: string
          id?: string
          minutes?: number
          note?: string | null
          user_id?: string
        }
        Update: {
          start_time?: string | null
          date?: string
          id?: string
          minutes?: number
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      deadlines: {
        Row: {
          in_calendar: boolean
          amount: number | null
          attachment_path: string | null
          category: Database["public"]["Enums"]["deadline_category"]
          completed_on: string | null
          created_at: string
          due_date: string
          id: string
          note: string | null
          payment_url: string | null
          title: string
          user_id: string
        }
        Insert: {
          in_calendar?: boolean
          amount?: number | null
          attachment_path?: string | null
          category?: Database["public"]["Enums"]["deadline_category"]
          completed_on?: string | null
          created_at?: string
          due_date: string
          id?: string
          note?: string | null
          payment_url?: string | null
          title: string
          user_id?: string
        }
        Update: {
          in_calendar?: boolean
          amount?: number | null
          attachment_path?: string | null
          category?: Database["public"]["Enums"]["deadline_category"]
          completed_on?: string | null
          created_at?: string
          due_date?: string
          id?: string
          note?: string | null
          payment_url?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      exam_sessions: {
        Row: {
          in_calendar: boolean
          created_at: string
          date: string
          exam_id: string
          id: string
          is_target: boolean
          location: string | null
          note: string | null
          outcome: Database["public"]["Enums"]["session_outcome"] | null
          registration_deadline: string | null
          start_time: string | null
          user_id: string
        }
        Insert: {
          in_calendar?: boolean
          created_at?: string
          date: string
          exam_id: string
          id?: string
          is_target?: boolean
          location?: string | null
          note?: string | null
          outcome?: Database["public"]["Enums"]["session_outcome"] | null
          registration_deadline?: string | null
          start_time?: string | null
          user_id?: string
        }
        Update: {
          in_calendar?: boolean
          created_at?: string
          date?: string
          exam_id?: string
          id?: string
          is_target?: boolean
          location?: string | null
          note?: string | null
          outcome?: Database["public"]["Enums"]["session_outcome"] | null
          registration_deadline?: string | null
          start_time?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_sessions_exam_id_user_id_fkey"
            columns: ["exam_id", "user_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      exams: {
        Row: {
          cfu: number
          code: string | null
          coefficient: number
          color: string
          created_at: string
          grade: number | null
          honors: boolean
          id: string
          kind: Database["public"]["Enums"]["exam_kind"]
          name: string
          optional: boolean
          passed_on: string | null
          position: number
          semester: number | null
          speed: number
          status: Database["public"]["Enums"]["exam_status"]
          user_id: string
          year: number | null
        }
        Insert: {
          cfu: number
          code?: string | null
          coefficient?: number
          color?: string
          created_at?: string
          grade?: number | null
          honors?: boolean
          id?: string
          kind?: Database["public"]["Enums"]["exam_kind"]
          name: string
          optional?: boolean
          passed_on?: string | null
          position?: number
          semester?: number | null
          speed?: number
          status?: Database["public"]["Enums"]["exam_status"]
          user_id?: string
          year?: number | null
        }
        Update: {
          cfu?: number
          code?: string | null
          coefficient?: number
          color?: string
          created_at?: string
          grade?: number | null
          honors?: boolean
          id?: string
          kind?: Database["public"]["Enums"]["exam_kind"]
          name?: string
          optional?: boolean
          passed_on?: string | null
          position?: number
          semester?: number | null
          speed?: number
          status?: Database["public"]["Enums"]["exam_status"]
          user_id?: string
          year?: number | null
        }
        Relationships: []
      }
      flashcard_reviews: {
        Row: {
          card_id: string
          id: string
          interval_days: number
          rating: number
          reviewed_at: string
          user_id: string
        }
        Insert: {
          card_id: string
          id?: string
          interval_days?: number
          rating: number
          reviewed_at?: string
          user_id?: string
        }
        Update: {
          card_id?: string
          id?: string
          interval_days?: number
          rating?: number
          reviewed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcard_reviews_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "flashcards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      flashcards: {
        Row: {
          back: string
          back_image: string | null
          created_at: string
          due_on: string | null
          ease: number
          exam_id: string
          front: string
          front_image: string | null
          id: string
          interval_days: number
          lapses: number
          last_reviewed_at: string | null
          lesson_id: string | null
          reps: number
          source: Database["public"]["Enums"]["card_source"]
          state: Database["public"]["Enums"]["card_state"]
          user_id: string
        }
        Insert: {
          back: string
          back_image?: string | null
          created_at?: string
          due_on?: string | null
          ease?: number
          exam_id: string
          front: string
          front_image?: string | null
          id?: string
          interval_days?: number
          lapses?: number
          last_reviewed_at?: string | null
          lesson_id?: string | null
          reps?: number
          source?: Database["public"]["Enums"]["card_source"]
          state?: Database["public"]["Enums"]["card_state"]
          user_id?: string
        }
        Update: {
          back?: string
          back_image?: string | null
          created_at?: string
          due_on?: string | null
          ease?: number
          exam_id?: string
          front?: string
          front_image?: string | null
          id?: string
          interval_days?: number
          lapses?: number
          last_reviewed_at?: string | null
          lesson_id?: string | null
          reps?: number
          source?: Database["public"]["Enums"]["card_source"]
          state?: Database["public"]["Enums"]["card_state"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcards_exam_id_user_id_fkey"
            columns: ["exam_id", "user_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "flashcards_lesson_id_user_id_fkey"
            columns: ["lesson_id", "user_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      lessons: {
        Row: {
          completed_at: string | null
          created_at: string
          duration_sec: number | null
          exam_id: string
          id: string
          position: number
          progress_sec: number
          title: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          duration_sec?: number | null
          exam_id: string
          id?: string
          position?: number
          progress_sec?: number
          title: string
          user_id?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          duration_sec?: number | null
          exam_id?: string
          id?: string
          position?: number
          progress_sec?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_exam_id_user_id_fkey"
            columns: ["exam_id", "user_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      notifications_sent: {
        Row: {
          deadline_id: string
          id: string
          kind: Database["public"]["Enums"]["notification_kind"]
          sent_at: string
          user_id: string
        }
        Insert: {
          deadline_id: string
          id?: string
          kind: Database["public"]["Enums"]["notification_kind"]
          sent_at?: string
          user_id: string
        }
        Update: {
          deadline_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["notification_kind"]
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_sent_deadline_id_user_id_fkey"
            columns: ["deadline_id", "user_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      plan_items: {
        Row: {
          start_time: string | null
          completed_at: string | null
          date: string
          end_sec: number | null
          id: string
          kind: Database["public"]["Enums"]["plan_item_kind"]
          lesson_id: string | null
          minutes: number
          plan_id: string
          position: number
          start_sec: number | null
          task_id: string | null
          user_id: string
        }
        Insert: {
          start_time?: string | null
          completed_at?: string | null
          date: string
          end_sec?: number | null
          id?: string
          kind: Database["public"]["Enums"]["plan_item_kind"]
          lesson_id?: string | null
          minutes: number
          plan_id: string
          position?: number
          start_sec?: number | null
          task_id?: string | null
          user_id?: string
        }
        Update: {
          start_time?: string | null
          completed_at?: string | null
          date?: string
          end_sec?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["plan_item_kind"]
          lesson_id?: string | null
          minutes?: number
          plan_id?: string
          position?: number
          start_sec?: number | null
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_items_lesson_id_user_id_fkey"
            columns: ["lesson_id", "user_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "plan_items_plan_id_user_id_fkey"
            columns: ["plan_id", "user_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "plan_items_task_id_user_id_fkey"
            columns: ["task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      plans: {
        Row: {
          pace_mode: string
          pace_value: number | null
          active: boolean
          created_at: string
          exam_id: string
          id: string
          last_recalculated_on: string | null
          review_days: number
          share_pct: number | null
          study_day_before: boolean
          target_session_id: string | null
          user_id: string
        }
        Insert: {
          pace_mode?: string
          pace_value?: number | null
          active?: boolean
          created_at?: string
          exam_id: string
          id?: string
          last_recalculated_on?: string | null
          review_days?: number
          share_pct?: number | null
          study_day_before?: boolean
          target_session_id?: string | null
          user_id?: string
        }
        Update: {
          pace_mode?: string
          pace_value?: number | null
          active?: boolean
          created_at?: string
          exam_id?: string
          id?: string
          last_recalculated_on?: string | null
          review_days?: number
          share_pct?: number | null
          study_day_before?: boolean
          target_session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plans_exam_id_user_id_fkey"
            columns: ["exam_id", "user_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "plans_target_session_id_user_id_fkey"
            columns: ["target_session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          exam_reminder_time: string
          exam_reminder_text: string
          exam_reminder_enabled: boolean
          calendar_token: string | null
          created_at: string
          default_coefficient: number
          default_lesson_minutes: number
          default_speed: number
          display_name: string | null
          exam_list_columns: string[]
          flashcards_new_per_day: number
          id: string
          onboarded: boolean
          pomodoro_long_break: number
          pomodoro_long_every: number
          pomodoro_short_break: number
          pomodoro_work: number
          review_days: number
          timezone: string
          total_cfu: number
        }
        Insert: {
          exam_reminder_time?: string
          exam_reminder_text?: string
          exam_reminder_enabled?: boolean
          calendar_token?: string | null
          created_at?: string
          default_coefficient?: number
          default_lesson_minutes?: number
          default_speed?: number
          display_name?: string | null
          exam_list_columns?: string[]
          flashcards_new_per_day?: number
          id: string
          onboarded?: boolean
          pomodoro_long_break?: number
          pomodoro_long_every?: number
          pomodoro_short_break?: number
          pomodoro_work?: number
          review_days?: number
          timezone?: string
          total_cfu?: number
        }
        Update: {
          exam_reminder_time?: string
          exam_reminder_text?: string
          exam_reminder_enabled?: boolean
          calendar_token?: string | null
          created_at?: string
          default_coefficient?: number
          default_lesson_minutes?: number
          default_speed?: number
          display_name?: string | null
          exam_list_columns?: string[]
          flashcards_new_per_day?: number
          id?: string
          onboarded?: boolean
          pomodoro_long_break?: number
          pomodoro_long_every?: number
          pomodoro_short_break?: number
          pomodoro_work?: number
          review_days?: number
          timezone?: string
          total_cfu?: number
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      study_sessions: {
        Row: {
          duration_sec: number
          ended_at: string
          exam_id: string | null
          id: string
          lesson_id: string | null
          mode: Database["public"]["Enums"]["timer_mode"]
          pomodoros: number
          started_at: string
          user_id: string
        }
        Insert: {
          duration_sec: number
          ended_at: string
          exam_id?: string | null
          id?: string
          lesson_id?: string | null
          mode: Database["public"]["Enums"]["timer_mode"]
          pomodoros?: number
          started_at: string
          user_id?: string
        }
        Update: {
          duration_sec?: number
          ended_at?: string
          exam_id?: string | null
          id?: string
          lesson_id?: string | null
          mode?: Database["public"]["Enums"]["timer_mode"]
          pomodoros?: number
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_sessions_exam_id_user_id_fkey"
            columns: ["exam_id", "user_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "study_sessions_lesson_id_user_id_fkey"
            columns: ["lesson_id", "user_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tasks: {
        Row: {
          completed_at: string | null
          created_at: string
          duration_min: number | null
          exam_id: string
          id: string
          position: number
          title: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          duration_min?: number | null
          exam_id: string
          id?: string
          position?: number
          title: string
          user_id?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          duration_min?: number | null
          exam_id?: string
          id?: string
          position?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_exam_id_user_id_fkey"
            columns: ["exam_id", "user_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      calendar_feed: { Args: { p_token: string }; Returns: Json }
      reorder_exams: {
        Args: { p_ids: string[] }
        Returns: undefined
      }
      reorder_lessons: { Args: { p_exam: string; p_ids: string[] }; Returns: undefined }
    }
    Enums: {
      card_source: "manuale" | "importata" | "ai"
      card_state: "nuova" | "in_apprendimento" | "ripasso"
      event_kind: "studio" | "promemoria" | "impegno"
      deadline_category: "tassa" | "isee" | "borsa" | "piano_studi" | "altro"
      exam_kind: "esame" | "idoneita"
      exam_status: "da_preparare" | "in_preparazione" | "da_prenotare" | "prenotato" | "sostenuto"
      notification_kind: "d30" | "d7"
      plan_item_kind: "lezione" | "attivita" | "ripasso"
      session_outcome: "superato" | "non_superato" | "ritirato"
      timer_mode: "pomodoro" | "libero"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      card_source: ["manuale", "importata", "ai"],
      card_state: ["nuova", "in_apprendimento", "ripasso"],
      event_kind: ["studio", "promemoria", "impegno"],
      deadline_category: ["tassa", "isee", "borsa", "piano_studi", "altro"],
      exam_kind: ["esame", "idoneita"],
      exam_status: ["da_preparare", "in_preparazione", "da_prenotare", "prenotato", "sostenuto"],
      notification_kind: ["d30", "d7"],
      plan_item_kind: ["lezione", "attivita", "ripasso"],
      session_outcome: ["superato", "non_superato", "ritirato"],
      timer_mode: ["pomodoro", "libero"],
    },
  },
} as const
