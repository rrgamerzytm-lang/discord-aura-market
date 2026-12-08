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
      api_sync_records: {
        Row: {
          created_at: string
          duration_ms: number | null
          endpoint: string
          http_status: number | null
          id: string
          item_count: number | null
          message: string | null
          outcome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_ms?: number | null
          endpoint: string
          http_status?: number | null
          id?: string
          item_count?: number | null
          message?: string | null
          outcome: string
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          endpoint?: string
          http_status?: number | null
          id?: string
          item_count?: number | null
          message?: string | null
          outcome?: string
        }
        Relationships: []
      }
      fulfillment_records: {
        Row: {
          created_at: string
          created_by: string | null
          delivery_info: string | null
          id: string
          note: string | null
          order_id: string
          simulated: boolean
          stage: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          delivery_info?: string | null
          id?: string
          note?: string | null
          order_id: string
          simulated?: boolean
          stage: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          delivery_info?: string | null
          id?: string
          note?: string | null
          order_id?: string
          simulated?: boolean
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "fulfillment_records_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          image: string | null
          name: string
          order_id: string
          product_id: string
          quantity: number
          type: string | null
          unit_price_usd: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          image?: string | null
          name: string
          order_id: string
          product_id: string
          quantity?: number
          type?: string | null
          unit_price_usd: number
        }
        Update: {
          id?: string
          image?: string | null
          name?: string
          order_id?: string
          product_id?: string
          quantity?: number
          type?: string | null
          unit_price_usd?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          email: string
          id: string
          order_number: string
          status: string
          total_usd: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          order_number: string
          status?: string
          total_usd: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          order_number?: string
          status?: string
          total_usd?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          address: string | null
          amount_usd: number
          confirmed_at: string | null
          created_at: string
          crypto_amount: string | null
          expires_at: string
          id: string
          is_test: boolean
          method: string
          network: string | null
          order_id: string
          status: string
          tx_reference: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          amount_usd: number
          confirmed_at?: string | null
          created_at?: string
          crypto_amount?: string | null
          expires_at: string
          id?: string
          is_test?: boolean
          method: string
          network?: string | null
          order_id: string
          status?: string
          tx_reference?: string | null
        }
        Update: {
          address?: string | null
          amount_usd?: number
          confirmed_at?: string | null
          created_at?: string
          crypto_amount?: string | null
          expires_at?: string
          id?: string
          is_test?: boolean
          method?: string
          network?: string | null
          order_id?: string
          status?: string
          tx_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          available_from: string | null
          available_until: string | null
          badge: string | null
          bundle: Json | null
          category: string
          contents: NonNullable<Json>
          description: string | null
          first_seen_at: string
          hidden: boolean
          id: string
          image_card: string | null
          image_render: string | null
          in_current_shop: boolean
          last_seen_at: string
          name: string
          override_price_usd: number | null
          position: number
          price_amount: number | null
          price_currency: string | null
          price_label: string | null
          price_regular: number | null
          rarity_color: string | null
          rarity_name: string | null
          rarity_rank: number
          section_title: string | null
          sold_out: boolean
          source: string
          stock: number | null
          type: string
          until_label: string | null
          upcoming: boolean
          updated_at: string
          usd_price: number | null
        }
        ComputedFields: never
        Insert: {
          available_from?: string | null
          available_until?: string | null
          badge?: string | null
          bundle?: Json | null
          category?: string
          contents?: NonNullable<Json>
          description?: string | null
          first_seen_at?: string
          hidden?: boolean
          id: string
          image_card?: string | null
          image_render?: string | null
          in_current_shop?: boolean
          last_seen_at?: string
          name: string
          override_price_usd?: number | null
          position?: number
          price_amount?: number | null
          price_currency?: string | null
          price_label?: string | null
          price_regular?: number | null
          rarity_color?: string | null
          rarity_name?: string | null
          rarity_rank?: number
          section_title?: string | null
          sold_out?: boolean
          source?: string
          stock?: number | null
          type?: string
          until_label?: string | null
          upcoming?: boolean
          updated_at?: string
          usd_price?: never
        }
        Update: {
          available_from?: string | null
          available_until?: string | null
          badge?: string | null
          bundle?: Json | null
          category?: string
          contents?: NonNullable<Json>
          description?: string | null
          first_seen_at?: string
          hidden?: boolean
          id?: string
          image_card?: string | null
          image_render?: string | null
          in_current_shop?: boolean
          last_seen_at?: string
          name?: string
          override_price_usd?: number | null
          position?: number
          price_amount?: number | null
          price_currency?: string | null
          price_label?: string | null
          price_regular?: number | null
          rarity_color?: string | null
          rarity_name?: string | null
          rarity_rank?: number
          section_title?: string | null
          sold_out?: boolean
          source?: string
          stock?: number | null
          type?: string
          until_label?: string | null
          upcoming?: boolean
          updated_at?: string
          usd_price?: never
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
        }
        Relationships: []
      }
      reviews: {
        Row: {
          body: string
          created_at: string
          display_name: string
          id: string
          order_id: string | null
          product_id: string | null
          rating: number
          status: string
          user_id: string
          verified_purchase: boolean
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          display_name: string
          id?: string
          order_id?: string | null
          product_id?: string | null
          rating: number
          status?: string
          user_id: string
          verified_purchase?: boolean
        }
        Update: {
          body?: string
          created_at?: string
          display_name?: string
          id?: string
          order_id?: string | null
          product_id?: string | null
          rating?: number
          status?: string
          user_id?: string
          verified_purchase?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          admin_reply: string | null
          category: string
          created_at: string
          email: string
          id: string
          message: string
          name: string
          order_number: string | null
          status: string
          subject: string
          ticket_number: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_reply?: string | null
          category?: string
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          order_number?: string | null
          status?: string
          subject: string
          ticket_number: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          admin_reply?: string | null
          category?: string
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          order_number?: string | null
          status?: string
          subject?: string
          ticket_number?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      sync_state: {
        Row: {
          attribution_url: string | null
          etag: string | null
          id: string
          item_count: number | null
          last_checked_at: string | null
          last_error: string | null
          last_success_at: string | null
          next_check_at: string
          shop_date: string | null
          source_updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          attribution_url?: string | null
          etag?: string | null
          id: string
          item_count?: number | null
          last_checked_at?: string | null
          last_error?: string | null
          last_success_at?: string | null
          next_check_at?: string
          shop_date?: string | null
          source_updated_at?: string | null
        }
        Update: {
          attribution_url?: string | null
          etag?: string | null
          id?: string
          item_count?: number | null
          last_checked_at?: string | null
          last_error?: string | null
          last_success_at?: string | null
          next_check_at?: string
          shop_date?: string | null
          source_updated_at?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      product_rarities: {
        Args: Record<PropertyKey, never>
        Returns: {
          item_count: number
          rarity_color: string
          rarity_name: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "user"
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

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
