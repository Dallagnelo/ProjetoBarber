// Gerado a partir do banco Supabase (npx supabase gen types typescript)

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      announcements: {
        Row: {
          body: string;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: string;
          product_id: string | null;
          recipients: number;
          title: string;
          url: string | null;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string;
          product_id?: string | null;
          recipients?: number;
          title: string;
          url?: string | null;
        };
        Update: {
          body?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string;
          product_id?: string | null;
          recipients?: number;
          title?: string;
          url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "announcements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "announcements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      appointments: {
        Row: {
          barber_id: string;
          client_id: string | null;
          client_name: string;
          client_phone: string | null;
          created_at: string;
          ends_at: string;
          extra_service_ids: string[];
          id: string;
          notes: string | null;
          payment_method: Database["public"]["Enums"]["payment_method"] | null;
          price_cents: number;
          service_id: string;
          services_label: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["appointment_status"];
        };
        ComputedFields: never;
        Insert: {
          barber_id: string;
          client_id?: string | null;
          client_name: string;
          client_phone?: string | null;
          created_at?: string;
          ends_at: string;
          extra_service_ids?: string[];
          id?: string;
          notes?: string | null;
          payment_method?: Database["public"]["Enums"]["payment_method"] | null;
          price_cents: number;
          service_id: string;
          services_label?: string | null;
          starts_at: string;
          status?: Database["public"]["Enums"]["appointment_status"];
        };
        Update: {
          barber_id?: string;
          client_id?: string | null;
          client_name?: string;
          client_phone?: string | null;
          created_at?: string;
          ends_at?: string;
          extra_service_ids?: string[];
          id?: string;
          notes?: string | null;
          payment_method?: Database["public"]["Enums"]["payment_method"] | null;
          price_cents?: number;
          service_id?: string;
          services_label?: string | null;
          starts_at?: string;
          status?: Database["public"]["Enums"]["appointment_status"];
        };
        Relationships: [
          {
            foreignKeyName: "appointments_barber_id_fkey";
            columns: ["barber_id"];
            isOneToOne: false;
            referencedRelation: "barbers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      barber_services: {
        Row: {
          barber_id: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          barber_id: string;
          service_id: string;
        };
        Update: {
          barber_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "barber_services_barber_id_fkey";
            columns: ["barber_id"];
            isOneToOne: false;
            referencedRelation: "barbers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "barber_services_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      barbers: {
        Row: {
          active: boolean;
          bio: string | null;
          created_at: string;
          id: string;
          name: string;
          photo_url: string | null;
          profile_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          bio?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          photo_url?: string | null;
          profile_id?: string | null;
        };
        Update: {
          active?: boolean;
          bio?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          photo_url?: string | null;
          profile_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "barbers_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          announcement_id: string | null;
          appointment_id: string | null;
          body: string;
          created_at: string;
          id: string;
          kind: string;
          push_sent_at: string | null;
          push_status: string | null;
          read_at: string | null;
          title: string;
          url: string | null;
          user_id: string;
          wa_message_id: string | null;
          wa_status: string | null;
        };
        ComputedFields: never;
        Insert: {
          announcement_id?: string | null;
          appointment_id?: string | null;
          body: string;
          created_at?: string;
          id?: string;
          kind: string;
          push_sent_at?: string | null;
          push_status?: string | null;
          read_at?: string | null;
          title: string;
          url?: string | null;
          user_id: string;
          wa_message_id?: string | null;
          wa_status?: string | null;
        };
        Update: {
          announcement_id?: string | null;
          appointment_id?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          push_sent_at?: string | null;
          push_status?: string | null;
          read_at?: string | null;
          title?: string;
          url?: string | null;
          user_id?: string;
          wa_message_id?: string | null;
          wa_status?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_announcement_id_fkey";
            columns: ["announcement_id"];
            isOneToOne: false;
            referencedRelation: "announcements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          product_id: string | null;
          product_name: string;
          qty: number;
          unit_price_cents: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          order_id: string;
          product_id?: string | null;
          product_name: string;
          qty: number;
          unit_price_cents: number;
        };
        Update: {
          id?: string;
          order_id?: string;
          product_id?: string | null;
          product_name?: string;
          qty?: number;
          unit_price_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          cancelled_at: string | null;
          client_id: string | null;
          created_at: string;
          created_by: string | null;
          customer_name: string;
          customer_phone: string | null;
          id: string;
          note: string | null;
          number: number;
          payment_method: Database["public"]["Enums"]["payment_method"] | null;
          picked_up_at: string | null;
          status: Database["public"]["Enums"]["order_status"];
          total_cents: number;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          client_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_name: string;
          customer_phone?: string | null;
          id?: string;
          note?: string | null;
          payment_method?: Database["public"]["Enums"]["payment_method"] | null;
          picked_up_at?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          total_cents?: number;
        };
        Update: {
          cancelled_at?: string | null;
          client_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_name?: string;
          customer_phone?: string | null;
          id?: string;
          note?: string | null;
          payment_method?: Database["public"]["Enums"]["payment_method"] | null;
          picked_up_at?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          total_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "orders_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      product_categories: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          sort_order: number;
          visible: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          sort_order?: number;
          visible?: boolean;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          sort_order?: number;
          visible?: boolean;
        };
        Relationships: [];
      };
      products: {
        Row: {
          active: boolean;
          category: string | null;
          category_id: string | null;
          created_at: string;
          gallery_paths: string[];
          description: string | null;
          id: string;
          image_path: string | null;
          in_stock: boolean;
          name: string;
          price_cents: number;
          sort_order: number;
          stock_qty: number;
          track_stock: boolean;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          category?: string | null;
          category_id?: string | null;
          created_at?: string;
          gallery_paths?: string[];
          description?: string | null;
          id?: string;
          image_path?: string | null;
          in_stock?: boolean;
          name: string;
          price_cents: number;
          sort_order?: number;
          stock_qty?: number;
          track_stock?: boolean;
        };
        Update: {
          active?: boolean;
          category?: string | null;
          category_id?: string | null;
          created_at?: string;
          gallery_paths?: string[];
          description?: string | null;
          id?: string;
          image_path?: string | null;
          in_stock?: boolean;
          name?: string;
          price_cents?: number;
          sort_order?: number;
          stock_qty?: number;
          track_stock?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "product_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          no_show_reset_at: string | null;
          phone: string | null;
          role: Database["public"]["Enums"]["user_role"];
          whatsapp_opt_in: boolean;
          whatsapp_opt_in_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name?: string;
          id: string;
          no_show_reset_at?: string | null;
          phone?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          whatsapp_opt_in?: boolean;
          whatsapp_opt_in_at?: string | null;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          no_show_reset_at?: string | null;
          phone?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          whatsapp_opt_in?: boolean;
          whatsapp_opt_in_at?: string | null;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          p256dh: string;
          user_agent: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          p256dh: string;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reviews: {
        Row: {
          appointment_id: string;
          barber_id: string;
          client_id: string | null;
          client_name: string;
          comment: string | null;
          created_at: string;
          id: string;
          rating: number;
        };
        ComputedFields: never;
        Insert: {
          appointment_id: string;
          barber_id: string;
          client_id?: string | null;
          client_name?: string;
          comment?: string | null;
          created_at?: string;
          id?: string;
          rating: number;
        };
        Update: {
          appointment_id?: string;
          barber_id?: string;
          client_id?: string | null;
          client_name?: string;
          comment?: string | null;
          created_at?: string;
          id?: string;
          rating?: number;
        };
        Relationships: [
          {
            foreignKeyName: "reviews_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: true;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_barber_id_fkey";
            columns: ["barber_id"];
            isOneToOne: false;
            referencedRelation: "barbers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      services: {
        Row: {
          active: boolean;
          created_at: string;
          description: string | null;
          duration_minutes: number;
          id: string;
          name: string;
          photo_url: string | null;
          price_cents: number;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          duration_minutes: number;
          id?: string;
          name: string;
          photo_url?: string | null;
          price_cents: number;
          sort_order?: number;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          duration_minutes?: number;
          id?: string;
          name?: string;
          photo_url?: string | null;
          price_cents?: number;
          sort_order?: number;
        };
        Relationships: [];
      };
      shop_settings: {
        Row: {
          address: string | null;
          id: boolean;
          max_days_ahead: number;
          max_no_shows: number;
          min_cancel_hours: number;
          name: string;
          notify_new_products: boolean;
          phone: string | null;
          remind_2h: boolean;
          remind_day_before: boolean;
          slot_interval_minutes: number;
          timezone: string;
          whatsapp_reminders: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          id?: boolean;
          max_days_ahead?: number;
          max_no_shows?: number;
          min_cancel_hours?: number;
          name?: string;
          notify_new_products?: boolean;
          phone?: string | null;
          remind_2h?: boolean;
          remind_day_before?: boolean;
          slot_interval_minutes?: number;
          timezone?: string;
          whatsapp_reminders?: boolean;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          id?: boolean;
          max_days_ahead?: number;
          max_no_shows?: number;
          min_cancel_hours?: number;
          name?: string;
          notify_new_products?: boolean;
          phone?: string | null;
          remind_2h?: boolean;
          remind_day_before?: boolean;
          slot_interval_minutes?: number;
          timezone?: string;
          whatsapp_reminders?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      stock_movements: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          kind: string;
          note: string | null;
          order_id: string | null;
          product_id: string;
          qty: number;
          balance: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: string;
          note?: string | null;
          order_id?: string | null;
          product_id: string;
          qty: number;
          balance: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string;
          note?: string | null;
          order_id?: string | null;
          product_id?: string;
          qty?: number;
          balance?: number;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      time_off: {
        Row: {
          barber_id: string;
          ends_at: string;
          id: string;
          reason: string | null;
          starts_at: string;
        };
        ComputedFields: never;
        Insert: {
          barber_id: string;
          ends_at: string;
          id?: string;
          reason?: string | null;
          starts_at: string;
        };
        Update: {
          barber_id?: string;
          ends_at?: string;
          id?: string;
          reason?: string | null;
          starts_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "time_off_barber_id_fkey";
            columns: ["barber_id"];
            isOneToOne: false;
            referencedRelation: "barbers";
            referencedColumns: ["id"];
          },
        ];
      };
      waitlist: {
        Row: {
          barber_id: string | null;
          client_id: string;
          created_at: string;
          day: string;
          id: string;
          notified_at: string | null;
          service_ids: string[];
        };
        ComputedFields: never;
        Insert: {
          barber_id?: string | null;
          client_id: string;
          created_at?: string;
          day: string;
          id?: string;
          notified_at?: string | null;
          service_ids?: string[];
        };
        Update: {
          barber_id?: string | null;
          client_id?: string;
          created_at?: string;
          day?: string;
          id?: string;
          notified_at?: string | null;
          service_ids?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "waitlist_barber_id_fkey";
            columns: ["barber_id"];
            isOneToOne: false;
            referencedRelation: "barbers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waitlist_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      working_hours: {
        Row: {
          barber_id: string;
          end_time: string;
          id: string;
          start_time: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          barber_id: string;
          end_time: string;
          id?: string;
          start_time: string;
          weekday: number;
        };
        Update: {
          barber_id?: string;
          end_time?: string;
          id?: string;
          start_time?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "working_hours_barber_id_fkey";
            columns: ["barber_id"];
            isOneToOne: false;
            referencedRelation: "barbers";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      barber_ratings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          average: number;
          barber_id: string;
          total: number;
        }[];
      };
      busy_slots: {
        Args: { p_barber_id: string; p_from: string; p_to: string };
        Returns: {
          ends_at: string;
          starts_at: string;
        }[];
      };
      cancel_my_appointment: { Args: { p_id: string }; Returns: undefined };
      claim_pending_notifications: {
        Args: { p_limit?: number };
        Returns: {
          announcement_id: string | null;
          appointment_id: string | null;
          body: string;
          created_at: string;
          id: string;
          kind: string;
          push_sent_at: string | null;
          push_status: string | null;
          read_at: string | null;
          title: string;
          url: string | null;
          user_id: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "notifications";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      client_no_show_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          client_id: string;
          no_shows: number;
        }[];
      };
      enqueue_reminders: { Args: Record<PropertyKey, never>; Returns: number };
      mark_notifications_read: { Args: Record<PropertyKey, never>; Returns: undefined };
      create_order: {
        Args: {
          p_client?: string;
          p_customer_name: string;
          p_customer_phone?: string;
          p_items: Json;
          p_note?: string;
          p_picked_up?: boolean;
        };
        Returns: string;
      };
      my_booking_status: {
        Args: Record<PropertyKey, never>;
        Returns: {
          blocked: boolean;
          max_no_shows: number;
          no_shows: number;
        }[];
      };
      push_config: { Args: Record<PropertyKey, never>; Returns: Json };
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string; p_user_agent: string };
        Returns: undefined;
      };
      send_announcement: {
        Args: {
          p_body: string;
          p_kind?: string;
          p_product_id?: string;
          p_title: string;
          p_url: string;
        };
        Returns: number;
      };
      set_order_payment: {
        Args: { p_method: Database["public"]["Enums"]["payment_method"]; p_order: string };
        Returns: undefined;
      };
      set_order_status: {
        Args: { p_order: string; p_status: Database["public"]["Enums"]["order_status"] };
        Returns: undefined;
      };
      stock_move: {
        Args: { p_kind: string; p_note?: string; p_product: string; p_qty: number };
        Returns: number;
      };
      submit_review: {
        Args: { p_appointment: string; p_comment: string; p_rating: number };
        Returns: undefined;
      };
    };
    Enums: {
      appointment_status: "scheduled" | "completed" | "cancelled" | "no_show";
      order_status: "reservado" | "retirado" | "cancelado";
      payment_method: "pix" | "dinheiro" | "debito" | "credito";
      user_role: "client" | "barber" | "admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      appointment_status: ["scheduled", "completed", "cancelled", "no_show"],
      order_status: ["reservado", "retirado", "cancelado"],
      payment_method: ["pix", "dinheiro", "debito", "credito"],
      user_role: ["client", "barber", "admin"],
    },
  },
} as const;
