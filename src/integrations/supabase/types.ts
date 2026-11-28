export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      ai_personalities: {
        Row: {
          assistant_name: string;
          communication_style: string;
          created_at: string;
          custom_instructions: string;
          emoji_usage: string;
          formality_level: string;
          id: string;
          initial_greeting: string;
          objection_handling_style: string;
          product_presentation_style: string;
          prohibited_behaviors: string;
          response_length: string;
          tone_of_voice: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          assistant_name?: string;
          communication_style?: string;
          created_at?: string;
          custom_instructions?: string;
          emoji_usage?: string;
          formality_level?: string;
          id?: string;
          initial_greeting?: string;
          objection_handling_style?: string;
          product_presentation_style?: string;
          prohibited_behaviors?: string;
          response_length?: string;
          tone_of_voice?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          assistant_name?: string;
          communication_style?: string;
          created_at?: string;
          custom_instructions?: string;
          emoji_usage?: string;
          formality_level?: string;
          id?: string;
          initial_greeting?: string;
          objection_handling_style?: string;
          product_presentation_style?: string;
          prohibited_behaviors?: string;
          response_length?: string;
          tone_of_voice?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      automations: {
        Row: {
          automation_type: string;
          config: Json;
          created_at: string;
          description: string;
          id: string;
          is_enabled: boolean;
          message_template: string;
          name: string;
          requires_integration: string | null;
          trigger_delay_minutes: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          automation_type: string;
          config?: Json;
          created_at?: string;
          description?: string;
          id?: string;
          is_enabled?: boolean;
          message_template?: string;
          name: string;
          requires_integration?: string | null;
          trigger_delay_minutes?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          automation_type?: string;
          config?: Json;
          created_at?: string;
          description?: string;
          id?: string;
          is_enabled?: boolean;
          message_template?: string;
          name?: string;
          requires_integration?: string | null;
          trigger_delay_minutes?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      conversations: {
        Row: {
          active_script_id: string | null;
          ai_auto_enabled: boolean;
          channel: string;
          created_at: string;
          current_script_step: number;
          customer_avatar_url: string | null;
          customer_email: string;
          customer_name: string;
          customer_phone: string;
          campaign_name: string;
          ad_name: string;
          flow_name: string;
          funnel_stage: string;
          payment_status: string;
          id: string;
          interest_summary: string;
          interested_product_id: string | null;
          last_message_at: string;
          last_message_preview: string;
          notes: string;
          potential_value: number;
          sale_closed: boolean;
          sale_closed_at: string | null;
          sale_value: number;
          status: string;
          unread_count: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          active_script_id?: string | null;
          ai_auto_enabled?: boolean;
          channel?: string;
          created_at?: string;
          current_script_step?: number;
          customer_avatar_url?: string | null;
          customer_email?: string;
          customer_name: string;
          customer_phone?: string;
          campaign_name?: string;
          ad_name?: string;
          flow_name?: string;
          funnel_stage?: string;
          payment_status?: string;
          id?: string;
          interest_summary?: string;
          interested_product_id?: string | null;
          last_message_at?: string;
          last_message_preview?: string;
          notes?: string;
          potential_value?: number;
          sale_closed?: boolean;
          sale_closed_at?: string | null;
          sale_value?: number;
          status?: string;
          unread_count?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          active_script_id?: string | null;
          ai_auto_enabled?: boolean;
          channel?: string;
          created_at?: string;
          current_script_step?: number;
          customer_avatar_url?: string | null;
          customer_email?: string;
          customer_name?: string;
          customer_phone?: string;
          campaign_name?: string;
          ad_name?: string;
          flow_name?: string;
          funnel_stage?: string;
          payment_status?: string;
          id?: string;
          interest_summary?: string;
          interested_product_id?: string | null;
          last_message_at?: string;
          last_message_preview?: string;
          notes?: string;
          potential_value?: number;
          sale_closed?: boolean;
          sale_closed_at?: string | null;
          sale_value?: number;
          status?: string;
          unread_count?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversations_active_script_id_fkey";
            columns: ["active_script_id"];
            isOneToOne: false;
            referencedRelation: "sales_scripts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_interested_product_id_fkey";
            columns: ["interested_product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      integration_configs: {
        Row: {
          created_at: string;
          display_name: string;
          endpoint_url: string;
          id: string;
          is_enabled: boolean;
          model_name: string;
          secret_env_name: string;
          service_key: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          display_name: string;
          endpoint_url?: string;
          id?: string;
          is_enabled?: boolean;
          model_name?: string;
          secret_env_name?: string;
          service_key: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          endpoint_url?: string;
          id?: string;
          is_enabled?: boolean;
          model_name?: string;
          secret_env_name?: string;
          service_key?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      knowledge_items: {
        Row: {
          category: string;
          content: string;
          created_at: string;
          external_url: string | null;
          file_name: string | null;
          file_path: string | null;
          file_size: number | null;
          id: string;
          is_active: boolean;
          source_type: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          category?: string;
          content?: string;
          created_at?: string;
          external_url?: string | null;
          file_name?: string | null;
          file_path?: string | null;
          file_size?: number | null;
          id?: string;
          is_active?: boolean;
          source_type?: string;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          category?: string;
          content?: string;
          created_at?: string;
          external_url?: string | null;
          file_name?: string | null;
          file_path?: string | null;
          file_size?: number | null;
          id?: string;
          is_active?: boolean;
          source_type?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          audio_duration_seconds: number | null;
          content: string;
          conversation_id: string;
          created_at: string;
          delivery_status: string;
          id: string;
          media_name: string | null;
          media_path: string | null;
          media_type: string;
          media_url: string | null;
          script_step_index: number | null;
          sender_type: string;
          user_id: string;
        };
        Insert: {
          audio_duration_seconds?: number | null;
          content?: string;
          conversation_id: string;
          created_at?: string;
          delivery_status?: string;
          id?: string;
          media_name?: string | null;
          media_path?: string | null;
          media_type?: string;
          media_url?: string | null;
          script_step_index?: number | null;
          sender_type: string;
          user_id: string;
        };
        Update: {
          audio_duration_seconds?: number | null;
          content?: string;
          conversation_id?: string;
          created_at?: string;
          delivery_status?: string;
          id?: string;
          media_name?: string | null;
          media_path?: string | null;
          media_type?: string;
          media_url?: string | null;
          script_step_index?: number | null;
          sender_type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      pix_charges: {
        Row: {
          amount: number;
          bank_name: string;
          beneficiary_name: string;
          city: string;
          confirmation_source: string;
          conversation_id: string;
          copy_paste: string;
          created_at: string;
          currency: string;
          customer_name: string;
          expires_at: string | null;
          external_id: string;
          id: string;
          instructions: string;
          key_type: string;
          method: string;
          paid_at: string | null;
          pix_key: string;
          plan_id: string | null;
          plan_name: string;
          product_id: string | null;
          product_name: string;
          provider: string;
          qr_image_path: string | null;
          receipt_status: string;
          confirmed_by: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount: number;
          bank_name?: string;
          beneficiary_name?: string;
          city?: string;
          confirmation_source?: string;
          conversation_id: string;
          copy_paste?: string;
          created_at?: string;
          currency?: string;
          customer_name?: string;
          expires_at?: string | null;
          external_id?: string;
          id?: string;
          instructions?: string;
          key_type: string;
          method?: string;
          paid_at?: string | null;
          pix_key?: string;
          plan_id?: string | null;
          plan_name?: string;
          product_id?: string | null;
          product_name?: string;
          provider?: string;
          qr_image_path?: string | null;
          receipt_status?: string;
          confirmed_by?: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount?: number;
          bank_name?: string;
          beneficiary_name?: string;
          city?: string;
          confirmation_source?: string;
          conversation_id?: string;
          copy_paste?: string;
          created_at?: string;
          currency?: string;
          customer_name?: string;
          expires_at?: string | null;
          external_id?: string;
          id?: string;
          instructions?: string;
          key_type?: string;
          method?: string;
          paid_at?: string | null;
          pix_key?: string;
          plan_id?: string | null;
          plan_name?: string;
          product_id?: string | null;
          product_name?: string;
          provider?: string;
          qr_image_path?: string | null;
          receipt_status?: string;
          confirmed_by?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pix_charges_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pix_charges_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "product_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pix_charges_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      pix_configs: {
        Row: {
          additional_instructions: string;
          bank_name: string;
          beneficiary_name: string;
          city: string;
          created_at: string;
          id: string;
          is_enabled: boolean;
          key_type: string;
          pix_key: string;
          provider: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          additional_instructions?: string;
          bank_name?: string;
          beneficiary_name?: string;
          city?: string;
          created_at?: string;
          id?: string;
          is_enabled?: boolean;
          key_type?: string;
          pix_key?: string;
          provider?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          additional_instructions?: string;
          bank_name?: string;
          beneficiary_name?: string;
          city?: string;
          created_at?: string;
          id?: string;
          is_enabled?: boolean;
          key_type?: string;
          pix_key?: string;
          provider?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      product_plans: {
        Row: {
          additional_instructions: string;
          bank_name: string;
          beneficiary_name: string;
          checkout_url: string;
          city: string;
          created_at: string;
          description: string;
          id: string;
          is_active: boolean;
          key_type: string | null;
          name: string;
          pix_key: string;
          price: number;
          product_id: string;
          promo_price: number | null;
          signup_url: string;
          delivery_message: string;
          sort_order: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          additional_instructions?: string;
          bank_name?: string;
          beneficiary_name?: string;
          checkout_url?: string;
          city?: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_active?: boolean;
          key_type?: string | null;
          name: string;
          pix_key?: string;
          price?: number;
          product_id: string;
          promo_price?: number | null;
          signup_url?: string;
          delivery_message?: string;
          sort_order?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          additional_instructions?: string;
          bank_name?: string;
          beneficiary_name?: string;
          checkout_url?: string;
          city?: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_active?: boolean;
          key_type?: string | null;
          name?: string;
          pix_key?: string;
          price?: number;
          product_id?: string;
          promo_price?: number | null;
          signup_url?: string;
          delivery_message?: string;
          sort_order?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_plans_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          benefits: string[];
          checkout_url: string;
          complementary_notes: string;
          cover_image_path: string | null;
          cover_image_url: string | null;
          created_at: string;
          demo_url: string;
          description: string;
          faqs: Json;
          id: string;
          is_active: boolean;
          materials_url: string;
          name: string;
          presentation_url: string;
          price: number;
          promo_price: number | null;
          target_audience: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          benefits?: string[];
          checkout_url?: string;
          complementary_notes?: string;
          cover_image_path?: string | null;
          cover_image_url?: string | null;
          created_at?: string;
          demo_url?: string;
          description?: string;
          faqs?: Json;
          id?: string;
          is_active?: boolean;
          materials_url?: string;
          name: string;
          presentation_url?: string;
          price?: number;
          promo_price?: number | null;
          target_audience?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          benefits?: string[];
          checkout_url?: string;
          complementary_notes?: string;
          cover_image_path?: string | null;
          cover_image_url?: string | null;
          created_at?: string;
          demo_url?: string;
          description?: string;
          faqs?: Json;
          id?: string;
          is_active?: boolean;
          materials_url?: string;
          name?: string;
          presentation_url?: string;
          price?: number;
          promo_price?: number | null;
          target_audience?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          ai_enabled: boolean;
          ai_model: string;
          ai_provider: string;
          ai_voice_enabled: boolean;
          ai_voice_provider: string;
          avatar_path: string | null;
          business_name: string;
          created_at: string;
          full_name: string;
          id: string;
          mascot_path: string | null;
          notify_human_handoff: boolean;
          notify_new_message: boolean;
          notify_sale_closed: boolean;
          phone: string;
          privacy_lgpd_notice: boolean;
          sale_sound_enabled: boolean;
          sale_sound_volume: number;
          security_session_timeout_min: number;
          theme_accent: string;
          updated_at: string;
          working_hours_enabled: boolean;
          working_hours_end: string;
          working_hours_start: string;
        };
        Insert: {
          ai_enabled?: boolean;
          ai_model?: string;
          ai_provider?: string;
          ai_voice_enabled?: boolean;
          ai_voice_provider?: string;
          avatar_path?: string | null;
          business_name?: string;
          created_at?: string;
          full_name?: string;
          id: string;
          mascot_path?: string | null;
          notify_human_handoff?: boolean;
          notify_new_message?: boolean;
          notify_sale_closed?: boolean;
          phone?: string;
          privacy_lgpd_notice?: boolean;
          sale_sound_enabled?: boolean;
          sale_sound_volume?: number;
          security_session_timeout_min?: number;
          theme_accent?: string;
          updated_at?: string;
          working_hours_enabled?: boolean;
          working_hours_end?: string;
          working_hours_start?: string;
        };
        Update: {
          ai_enabled?: boolean;
          ai_model?: string;
          ai_provider?: string;
          ai_voice_enabled?: boolean;
          ai_voice_provider?: string;
          avatar_path?: string | null;
          business_name?: string;
          created_at?: string;
          full_name?: string;
          id?: string;
          mascot_path?: string | null;
          notify_human_handoff?: boolean;
          notify_new_message?: boolean;
          notify_sale_closed?: boolean;
          phone?: string;
          privacy_lgpd_notice?: boolean;
          sale_sound_enabled?: boolean;
          sale_sound_volume?: number;
          security_session_timeout_min?: number;
          theme_accent?: string;
          updated_at?: string;
          working_hours_enabled?: boolean;
          working_hours_end?: string;
          working_hours_start?: string;
        };
        Relationships: [];
      };
      sales_scripts: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          is_active: boolean;
          name: string;
          product_id: string | null;
          steps: Json;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          description?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          product_id?: string | null;
          steps?: Json;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          product_id?: string | null;
          steps?: Json;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sales_scripts_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      public_chat_links: {
        Row: {
          ad_name: string;
          campaign_name: string;
          created_at: string;
          expires_at: string | null;
          flow_name: string;
          id: string;
          is_active: boolean;
          label: string;
          last_used_at: string | null;
          max_uses: number | null;
          revoked_at: string | null;
          token_hash: string;
          uses_count: number;
          user_id: string;
        };
        Insert: {
          ad_name?: string;
          campaign_name?: string;
          created_at?: string;
          expires_at?: string | null;
          flow_name?: string;
          id?: string;
          is_active?: boolean;
          label?: string;
          last_used_at?: string | null;
          max_uses?: number | null;
          revoked_at?: string | null;
          token_hash: string;
          uses_count?: number;
          user_id: string;
        };
        Update: {
          ad_name?: string;
          campaign_name?: string;
          created_at?: string;
          expires_at?: string | null;
          flow_name?: string;
          id?: string;
          is_active?: boolean;
          label?: string;
          last_used_at?: string | null;
          max_uses?: number | null;
          revoked_at?: string | null;
          token_hash?: string;
          uses_count?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      whatsapp_connection_logs: {
        Row: {
          created_at: string;
          event_type: string;
          id: string;
          message: string;
          status: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          event_type: string;
          id?: string;
          message: string;
          status: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          event_type?: string;
          id?: string;
          message?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      whatsapp_connections: {
        Row: {
          connected_at: string | null;
          connected_phone: string | null;
          created_at: string;
          id: string;
          last_error: string | null;
          provider_mode: string;
          status: string;
          updated_at: string;
          user_id: string;
          webhook_endpoint: string;
        };
        Insert: {
          connected_at?: string | null;
          connected_phone?: string | null;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          provider_mode?: string;
          status?: string;
          updated_at?: string;
          user_id: string;
          webhook_endpoint?: string;
        };
        Update: {
          connected_at?: string | null;
          connected_phone?: string | null;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          provider_mode?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
          webhook_endpoint?: string;
        };
        Relationships: [];
      };
      payment_receipts: {
        Row: {
          charge_id: string | null;
          conversation_id: string;
          created_at: string;
          decision_reason: string;
          duplicate_of: string | null;
          evaluation: Json;
          extraction: Json;
          file_name: string;
          file_size: number;
          financial_reference: string;
          financial_status: string;
          id: string;
          message_id: string | null;
          mime_type: string;
          reviewed_at: string | null;
          reviewed_by: string;
          sha256: string;
          status: string;
          storage_path: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          charge_id?: string | null;
          conversation_id: string;
          created_at?: string;
          decision_reason?: string;
          duplicate_of?: string | null;
          evaluation?: Json;
          extraction?: Json;
          file_name?: string;
          file_size?: number;
          financial_reference?: string;
          financial_status?: string;
          id?: string;
          message_id?: string | null;
          mime_type?: string;
          reviewed_at?: string | null;
          reviewed_by?: string;
          sha256: string;
          status?: string;
          storage_path: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          charge_id?: string | null;
          conversation_id?: string;
          created_at?: string;
          decision_reason?: string;
          duplicate_of?: string | null;
          evaluation?: Json;
          extraction?: Json;
          file_name?: string;
          file_size?: number;
          financial_reference?: string;
          financial_status?: string;
          id?: string;
          message_id?: string | null;
          mime_type?: string;
          reviewed_at?: string | null;
          reviewed_by?: string;
          sha256?: string;
          status?: string;
          storage_path?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      sales: {
        Row: {
          access_sent_at: string | null;
          ad_name: string;
          amount: number;
          campaign_name: string;
          charge_id: string | null;
          conversation_id: string;
          created_at: string;
          customer_email: string;
          customer_name: string;
          customer_phone: string;
          delivery_message: string;
          flow_name: string;
          id: string;
          paid_at: string;
          payment_method: string;
          payment_status: string;
          plan_id: string | null;
          plan_name: string;
          product_id: string | null;
          product_name: string;
          receipt_id: string | null;
          registration_email: string;
          registration_status: string;
          signup_url: string;
          transaction_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          access_sent_at?: string | null;
          ad_name?: string;
          amount?: number;
          campaign_name?: string;
          charge_id?: string | null;
          conversation_id: string;
          created_at?: string;
          customer_email?: string;
          customer_name?: string;
          customer_phone?: string;
          delivery_message?: string;
          flow_name?: string;
          id?: string;
          paid_at?: string;
          payment_method?: string;
          payment_status?: string;
          plan_id?: string | null;
          plan_name?: string;
          product_id?: string | null;
          product_name?: string;
          receipt_id?: string | null;
          registration_email?: string;
          registration_status?: string;
          signup_url?: string;
          transaction_id?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          access_sent_at?: string | null;
          ad_name?: string;
          amount?: number;
          campaign_name?: string;
          charge_id?: string | null;
          conversation_id?: string;
          created_at?: string;
          customer_email?: string;
          customer_name?: string;
          customer_phone?: string;
          delivery_message?: string;
          flow_name?: string;
          id?: string;
          paid_at?: string;
          payment_method?: string;
          payment_status?: string;
          plan_id?: string | null;
          plan_name?: string;
          product_id?: string | null;
          product_name?: string;
          receipt_id?: string | null;
          registration_email?: string;
          registration_status?: string;
          signup_url?: string;
          transaction_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      sale_notifications: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          kind: string;
          payload: Json;
          read_at: string | null;
          sale_id: string | null;
          title: string;
          user_id: string;
        };
        Insert: {
          body?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          payload?: Json;
          read_at?: string | null;
          sale_id?: string | null;
          title?: string;
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          payload?: Json;
          read_at?: string | null;
          sale_id?: string | null;
          title?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      access_invites: {
        Row: {
          created_at: string;
          email: string;
          error_message: string;
          expires_at: string | null;
          id: string;
          provider: string;
          reference: string;
          sale_id: string;
          status: string;
          used_at: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          email?: string;
          error_message?: string;
          expires_at?: string | null;
          id?: string;
          provider?: string;
          reference?: string;
          sale_id: string;
          status?: string;
          used_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          error_message?: string;
          expires_at?: string | null;
          id?: string;
          provider?: string;
          reference?: string;
          sale_id?: string;
          status?: string;
          used_at?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      payment_audit_logs: {
        Row: {
          action: string;
          actor: string;
          created_at: string;
          details: Json;
          entity_id: string | null;
          entity_type: string;
          id: string;
          user_id: string;
        };
        Insert: {
          action: string;
          actor?: string;
          created_at?: string;
          details?: Json;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          user_id: string;
        };
        Update: {
          action?: string;
          actor?: string;
          created_at?: string;
          details?: Json;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
