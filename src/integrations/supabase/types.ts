export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type SuggestionRow = {
  id: string;
  user_id: string | null;
  request_id: string;
  submission_hash: string;
  name: string;
  organiser: string;
  city: string;
  location: string | null;
  region: string | null;
  postcode: string | null;
  type: string | null;
  recurrence: string | null;
  event_date: string | null;
  review: Json | null;
  review_region: string | null;
  review_status: string | null;
  status: string;
  market_id: number | null;
  review_id: string | null;
  decision_payload: Json | null;
  moderated_by: string | null;
  moderated_at: string | null;
  created_at: string;
};

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      markets: {
        Row: {
          categories_accepted: string[]
          city: string
          created_at: string
          description: string | null
          event_date: string | null;
          frequency: string | null
          hours: string | null
          id: number
          location: string
          name: string
          organiser: string | null
          postcode: string | null
          region: string
          slug: string
          stall_fee_max: number | null
          stall_fee_min: number | null
          type: string
          typical_days: string | null
        }
        ComputedFields: never
        Insert: {
          categories_accepted?: string[]
          city: string
          created_at?: string
          description?: string | null
          event_date?: string | null;
          frequency?: string | null
          hours?: string | null
          id?: number
          location: string
          name: string
          organiser?: string | null
          postcode?: string | null
          region: string
          slug: string
          stall_fee_max?: number | null
          stall_fee_min?: number | null
          type: string
          typical_days?: string | null
        }
        Update: {
          categories_accepted?: string[]
          city?: string
          created_at?: string
          description?: string | null
          event_date?: string | null;
          frequency?: string | null
          hours?: string | null
          id?: number
          location?: string
          name?: string
          organiser?: string | null
          postcode?: string | null
          region?: string
          slug?: string
          stall_fee_max?: number | null
          stall_fee_min?: number | null
          type?: string
          typical_days?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          id: string
          onboarded: boolean
          product_category: string | null
          trading_region: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id: string
          onboarded?: boolean
          product_category?: string | null
          trading_region?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          onboarded?: boolean
          product_category?: string | null
          trading_region?: string | null
        }
        Relationships: []
      }
      review_flags: {
        Row: {
          created_at: string
          id: string
          reason: string
          review_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason: string
          review_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          review_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_flags_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      review_votes: {
        Row: {
          created_at: string
          id: string
          review_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          review_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          review_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_votes_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          crowd_spend_power: number
          footfall_quality: number
          helpful_count: number
          id: string
          legacy_id: number | null
          market_id: number
          organiser_communication: number
          product_category: string
          setup_logistics: number
          stall_fee_vs_return: number
          status: string
          trading_date: string
          trading_region: string | null
          user_id: string | null
          would_return: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          crowd_spend_power: number
          footfall_quality: number
          helpful_count?: number
          id?: string
          legacy_id?: number | null
          market_id: number
          organiser_communication: number
          product_category: string
          setup_logistics: number
          stall_fee_vs_return: number
          status?: string
          trading_date: string
          trading_region?: string | null
          user_id?: string | null
          would_return: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          crowd_spend_power?: number
          footfall_quality?: number
          helpful_count?: number
          id?: string
          legacy_id?: number | null
          market_id?: number
          organiser_communication?: number
          product_category?: string
          setup_logistics?: number
          stall_fee_vs_return?: number
          status?: string
          trading_date?: string
          trading_region?: string | null
          user_id?: string | null
          would_return?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      market_suggestions: {
        Row: SuggestionRow;
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "market_suggestions_market_id_fkey";
            columns: ["market_id"];
            isOneToOne: false;
            referencedRelation: "markets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "market_suggestions_review_id_fkey";
            columns: ["review_id"];
            isOneToOne: true;
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
        ];
      };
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
      public_reviews: {
        Row: Omit<
          Database["public"]["Tables"]["reviews"]["Row"],
          "user_id" | "legacy_id" | "created_at"
        >;
        Relationships: [];
      };
    };
    Functions: {
      submit_market_suggestion: {
        Args: { p_request_id: string; p_market: Json; p_review?: Json | null };
        Returns: Json;
      };
      moderate_market_suggestion: {
        Args: {
          p_id: string;
          p_action: string;
          p_review_status?: string;
          p_market?: Json | null;
          p_target_market_id?: number | null;
        };
        Returns: Json;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
