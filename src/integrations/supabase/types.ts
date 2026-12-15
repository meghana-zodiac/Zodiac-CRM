export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15";
  };
  public: {
    Tables: {
      proposal_shares: {
        Row: {
          id: string;
          account_id: string;
          owner_name: string;
          shared_on: string;
          source: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          owner_name: string;
          shared_on: string;
          source: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          owner_name?: string;
          shared_on?: string;
          source?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      client_contracts: {
        Row: {
          id: string;
          account_id: string;
          owner_name: string;
          agreement_details: Json;
          activity_status: string | null;
          recruiter: string | null;
          approach_date: string | null;
          visit_date: string | null;
          mandate_received_date: string | null;
          terms: string | null;
          notes: string | null;
          source_organisation: string | null;
          source_sector: string | null;
          source_place: string | null;
          contact_names: string | null;
          contact_designations: string | null;
          mobile_numbers: string | null;
          landline_numbers: string | null;
          email_addresses: string | null;
          source_key: string | null;
          revision: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          owner_name: string;
          agreement_details?: Json;
          activity_status?: string | null;
          recruiter?: string | null;
          approach_date?: string | null;
          visit_date?: string | null;
          mandate_received_date?: string | null;
          terms?: string | null;
          notes?: string | null;
          source_organisation?: string | null;
          source_sector?: string | null;
          source_place?: string | null;
          contact_names?: string | null;
          contact_designations?: string | null;
          mobile_numbers?: string | null;
          landline_numbers?: string | null;
          email_addresses?: string | null;
          source_key?: string | null;
          revision?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          owner_name?: string;
          agreement_details?: Json;
          activity_status?: string | null;
          recruiter?: string | null;
          approach_date?: string | null;
          visit_date?: string | null;
          mandate_received_date?: string | null;
          terms?: string | null;
          notes?: string | null;
          source_organisation?: string | null;
          source_sector?: string | null;
          source_place?: string | null;
          contact_names?: string | null;
          contact_designations?: string | null;
          mobile_numbers?: string | null;
          landline_numbers?: string | null;
          email_addresses?: string | null;
          source_key?: string | null;
          revision?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      client_contract_history: {
        Row: {
          id: string;
          contract_id: string;
          revision: number;
          changed_at: string;
          changed_by: string | null;
          actor_name: string;
          previous_values: Json | null;
          new_values: Json;
        };
        Insert: {
          id?: string;
          contract_id: string;
          revision: number;
          changed_at?: string;
          changed_by?: string | null;
          actor_name: string;
          previous_values?: Json | null;
          new_values: Json;
        };
        Update: {
          id?: string;
          contract_id?: string;
          revision?: number;
          changed_at?: string;
          changed_by?: string | null;
          actor_name?: string;
          previous_values?: Json | null;
          new_values?: Json;
        };
        Relationships: [];
      };

      bd_team_members: {
        Row: {
          access_role: string;
          access_status: string;
          active: boolean;
          created_at: string;
          display_name: string;
          device_access_required: boolean;
          device_limit: number;
          email: string;
          id: string;
          mobile_number: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          updated_at: string;
        };
        Insert: {
          access_role?: string;
          access_status?: string;
          active?: boolean;
          created_at?: string;
          display_name: string;
          device_access_required?: boolean;
          device_limit?: number;
          email: string;
          id: string;
          mobile_number?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          updated_at?: string;
        };
        Update: {
          access_role?: string;
          access_status?: string;
          active?: boolean;
          created_at?: string;
          display_name?: string;
          device_access_required?: boolean;
          device_limit?: number;
          email?: string;
          id?: string;
          mobile_number?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      crm_usage_sessions: {
        Row: {
          id: string;
          user_id: string;
          session_key: string;
          device_type: string;
          browser: string | null;
          operating_system: string | null;
          current_path: string | null;
          first_seen_at: string;
          last_seen_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          session_key: string;
          device_type: string;
          browser?: string | null;
          operating_system?: string | null;
          current_path?: string | null;
          first_seen_at?: string;
          last_seen_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          session_key?: string;
          device_type?: string;
          browser?: string | null;
          operating_system?: string | null;
          current_path?: string | null;
          first_seen_at?: string;
          last_seen_at?: string;
        };
        Relationships: [];
      };
      crm_usage_events: {
        Row: {
          id: number;
          user_id: string;
          event_type: string;
          action: string;
          entity_type: string | null;
          entity_id: string | null;
          entity_label: string | null;
          device_type: string;
          browser: string | null;
          operating_system: string | null;
          route: string | null;
          source: string;
          metadata: Json;
          occurred_at: string;
        };
        Insert: {
          id?: number;
          user_id?: string;
          event_type: string;
          action: string;
          entity_type?: string | null;
          entity_id?: string | null;
          entity_label?: string | null;
          device_type?: string;
          browser?: string | null;
          operating_system?: string | null;
          route?: string | null;
          source?: string;
          metadata?: Json;
          occurred_at?: string;
        };
        Update: {
          id?: number;
          user_id?: string;
          event_type?: string;
          action?: string;
          entity_type?: string | null;
          entity_id?: string | null;
          entity_label?: string | null;
          device_type?: string;
          browser?: string | null;
          operating_system?: string | null;
          route?: string | null;
          source?: string;
          metadata?: Json;
          occurred_at?: string;
        };
        Relationships: [];
      };
      crm_devices: {
        Row: {
          id: string;
          user_id: string;
          device_label: string;
          device_type: string;
          browser: string | null;
          operating_system: string | null;
          token_hash: string;
          approved_by: string;
          approved_at: string;
          expires_at: string;
          last_seen_at: string | null;
          last_ip: string | null;
          revoked_at: string | null;
          revoked_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          device_label: string;
          device_type: string;
          browser?: string | null;
          operating_system?: string | null;
          token_hash: string;
          approved_by: string;
          approved_at?: string;
          expires_at?: string;
          last_seen_at?: string | null;
          last_ip?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          device_label?: string;
          device_type?: string;
          browser?: string | null;
          operating_system?: string | null;
          token_hash?: string;
          approved_by?: string;
          approved_at?: string;
          expires_at?: string;
          last_seen_at?: string | null;
          last_ip?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      crm_device_enrollment_codes: {
        Row: {
          id: string;
          user_id: string;
          code_hash: string;
          created_by: string;
          expires_at: string;
          used_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          code_hash: string;
          created_by: string;
          expires_at: string;
          used_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          code_hash?: string;
          created_by?: string;
          expires_at?: string;
          used_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      accounts: {
        Row: {
          onboarded_on: string | null;
          email_addresses: string[];
          priority: string | null;
          notes: string | null;
          city: string | null;
          ceipal_client_number: string | null;
          ceipal_id: string | null;
          ceipal_last_synced_at: string | null;
          client_type: string | null;
          created_at: string;
          id: string;
          industry: string | null;
          name: string;
          owner_name: string | null;
          landline: string | null;
          phone: string | null;
          phone_2: string | null;
          website: string | null;
        };
        Insert: {
          onboarded_on?: string | null;
          email_addresses?: string[];
          priority?: string | null;
          notes?: string | null;
          city?: string | null;
          ceipal_client_number?: string | null;
          ceipal_id?: string | null;
          ceipal_last_synced_at?: string | null;
          client_type?: string | null;
          created_at?: string;
          id?: string;
          industry?: string | null;
          name: string;
          owner_name?: string | null;
          landline?: string | null;
          phone?: string | null;
          phone_2?: string | null;
          website?: string | null;
        };
        Update: {
          onboarded_on?: string | null;
          email_addresses?: string[];
          priority?: string | null;
          notes?: string | null;
          city?: string | null;
          ceipal_client_number?: string | null;
          ceipal_id?: string | null;
          ceipal_last_synced_at?: string | null;
          client_type?: string | null;
          created_at?: string;
          id?: string;
          industry?: string | null;
          name?: string;
          owner_name?: string | null;
          landline?: string | null;
          phone?: string | null;
          phone_2?: string | null;
          website?: string | null;
        };
        Relationships: [];
      };
      activities: {
        Row: {
          calendar_event_id: string | null;
          calendar_user_id: string | null;
          meeting_outcome: string | null;
          meeting_mode: string | null;
          meeting_held_on: string | null;
          activity_type: Database["public"]["Enums"]["activity_type"];
          completed_at: string | null;
          created_at: string;
          due_date: string | null;
          id: string;
          notes: string | null;
          owner_name: string | null;
          priority: string;
          related_to_id: string | null;
          related_to_type: string | null;
          reminder_at: string | null;
          service_details: Json;
          service_line: string | null;
          status: Database["public"]["Enums"]["activity_status"];
          title: string;
          updated_at: string;
        };
        Insert: {
          calendar_event_id?: string | null;
          calendar_user_id?: string | null;
          meeting_outcome?: string | null;
          meeting_mode?: string | null;
          meeting_held_on?: string | null;
          activity_type?: Database["public"]["Enums"]["activity_type"];
          completed_at?: string | null;
          created_at?: string;
          due_date?: string | null;
          id?: string;
          notes?: string | null;
          owner_name?: string | null;
          priority?: string;
          related_to_id?: string | null;
          related_to_type?: string | null;
          reminder_at?: string | null;
          service_details?: Json;
          service_line?: string | null;
          status?: Database["public"]["Enums"]["activity_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          calendar_event_id?: string | null;
          calendar_user_id?: string | null;
          meeting_outcome?: string | null;
          meeting_mode?: string | null;
          meeting_held_on?: string | null;
          activity_type?: Database["public"]["Enums"]["activity_type"];
          completed_at?: string | null;
          created_at?: string;
          due_date?: string | null;
          id?: string;
          notes?: string | null;
          owner_name?: string | null;
          priority?: string;
          related_to_id?: string | null;
          related_to_type?: string | null;
          reminder_at?: string | null;
          service_details?: Json;
          service_line?: string | null;
          status?: Database["public"]["Enums"]["activity_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      activity_push_deliveries: {
        Row: {
          activity_id: string;
          subscription_id: string;
          reminder_key: string;
          status: string;
          sent_at: string | null;
          error: string | null;
          created_at: string;
        };
        Insert: {
          activity_id: string;
          subscription_id: string;
          reminder_key: string;
          status?: string;
          sent_at?: string | null;
          error?: string | null;
          created_at?: string;
        };
        Update: {
          activity_id?: string;
          subscription_id?: string;
          reminder_key?: string;
          status?: string;
          sent_at?: string | null;
          error?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      cag_targets: {
        Row: {
          bookings_actual: number;
          bookings_target: number;
          created_at: string;
          id: string;
          owner_name: string;
          period_month: string;
          revenue_general_actual: number;
          revenue_recruitment_actual: number;
          revenue_target: number;
          updated_at: string;
        };
        Insert: {
          bookings_actual?: number;
          bookings_target?: number;
          created_at?: string;
          id?: string;
          owner_name?: string;
          period_month?: string;
          revenue_general_actual?: number;
          revenue_recruitment_actual?: number;
          revenue_target?: number;
          updated_at?: string;
        };
        Update: {
          bookings_actual?: number;
          bookings_target?: number;
          created_at?: string;
          id?: string;
          owner_name?: string;
          period_month?: string;
          revenue_general_actual?: number;
          revenue_recruitment_actual?: number;
          revenue_target?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      cag_monthly_summary: {
        Row: {
          source_meta: Json;
          bookings_actual: number;
          bookings_target: number;
          clients_acquired_actual: number;
          clients_acquired_target: number;
          clients_billed_actual: number;
          created_at: string;
          id: string;
          month: string;
          other_services_revenue_actual: number;
          recruitment_revenue_actual: number;
          recruitment_revenue_target: number;
          team_member: string;
          total_revenue_actual: number;
          updated_at: string;
        };
        Insert: {
          source_meta?: Json;
          bookings_actual?: number;
          bookings_target?: number;
          clients_acquired_actual?: number;
          clients_acquired_target?: number;
          clients_billed_actual?: number;
          created_at?: string;
          id?: string;
          month: string;
          other_services_revenue_actual?: number;
          recruitment_revenue_actual?: number;
          recruitment_revenue_target?: number;
          team_member: string;
          total_revenue_actual?: number;
          updated_at?: string;
        };
        Update: {
          source_meta?: Json;
          bookings_actual?: number;
          bookings_target?: number;
          clients_acquired_actual?: number;
          clients_acquired_target?: number;
          clients_billed_actual?: number;
          created_at?: string;
          id?: string;
          month?: string;
          other_services_revenue_actual?: number;
          recruitment_revenue_actual?: number;
          recruitment_revenue_target?: number;
          team_member?: string;
          total_revenue_actual?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      call_logs: {
        Row: {
          call_type: string | null;
          created_at: string;
          duration_seconds: number | null;
          id: string;
          phone_number: string | null;
          rep_name: string | null;
        };
        Insert: {
          call_type?: string | null;
          created_at?: string;
          duration_seconds?: number | null;
          id?: string;
          phone_number?: string | null;
          rep_name?: string | null;
        };
        Update: {
          call_type?: string | null;
          created_at?: string;
          duration_seconds?: number | null;
          id?: string;
          phone_number?: string | null;
          rep_name?: string | null;
        };
        Relationships: [];
      };
      ceipal_sync_state: {
        Row: {
          last_error: string | null;
          next_page: number;
          status: string;
          sync_key: string;
          total_synced: number;
          updated_at: string;
        };
        Insert: {
          last_error?: string | null;
          next_page?: number;
          status?: string;
          sync_key: string;
          total_synced?: number;
          updated_at?: string;
        };
        Update: {
          last_error?: string | null;
          next_page?: number;
          status?: string;
          sync_key?: string;
          total_synced?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      contacts: {
        Row: {
          linkedin_url: string | null;
          email_addresses: string[];
          account_id: string | null;
          additional_fields: Json;
          created_at: string;
          department: string | null;
          email: string | null;
          first_name: string | null;
          id: string;
          last_activity_date: string | null;
          last_name: string;
          owner_name: string | null;
          landline: string | null;
          phone: string | null;
          phone_2: string | null;
          title: string | null;
        };
        Insert: {
          linkedin_url?: string | null;
          email_addresses?: string[];
          account_id?: string | null;
          additional_fields?: Json;
          created_at?: string;
          department?: string | null;
          email?: string | null;
          first_name?: string | null;
          id?: string;
          last_activity_date?: string | null;
          last_name: string;
          owner_name?: string | null;
          landline?: string | null;
          phone?: string | null;
          phone_2?: string | null;
          title?: string | null;
        };
        Update: {
          linkedin_url?: string | null;
          email_addresses?: string[];
          account_id?: string | null;
          additional_fields?: Json;
          created_at?: string;
          department?: string | null;
          email?: string | null;
          first_name?: string | null;
          id?: string;
          last_activity_date?: string | null;
          last_name?: string;
          owner_name?: string | null;
          landline?: string | null;
          phone?: string | null;
          phone_2?: string | null;
          title?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      deals: {
        Row: {
          account_id: string | null;
          amount: number | null;
          closing_date: string | null;
          contact_id: string | null;
          created_at: string;
          deal_name: string;
          id: string;
          owner_name: string | null;
          service_details: Json;
          service_line: string | null;
          sla_signed_date: string | null;
          stage: Database["public"]["Enums"]["bd_stage"];
        };
        Insert: {
          account_id?: string | null;
          amount?: number | null;
          closing_date?: string | null;
          contact_id?: string | null;
          created_at?: string;
          deal_name: string;
          id?: string;
          owner_name?: string | null;
          service_details?: Json;
          service_line?: string | null;
          sla_signed_date?: string | null;
          stage?: Database["public"]["Enums"]["bd_stage"];
        };
        Update: {
          account_id?: string | null;
          amount?: number | null;
          closing_date?: string | null;
          contact_id?: string | null;
          created_at?: string;
          deal_name?: string;
          id?: string;
          owner_name?: string | null;
          service_details?: Json;
          service_line?: string | null;
          sla_signed_date?: string | null;
          stage?: Database["public"]["Enums"]["bd_stage"];
        };
        Relationships: [
          {
            foreignKeyName: "deals_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deals_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      daily_eod_reports: {
        Row: {
          best_outcome: string;
          created_at: string;
          employee_name: string;
          id: string;
          manager_comments: string | null;
          manager_review: string;
          metrics_snapshot: Json;
          next_day_priorities: string;
          report_date: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          submitted_at: string | null;
          support_needed: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          best_outcome?: string;
          created_at?: string;
          employee_name: string;
          id?: string;
          manager_comments?: string | null;
          manager_review?: string;
          metrics_snapshot?: Json;
          next_day_priorities?: string;
          report_date?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          submitted_at?: string | null;
          support_needed?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          best_outcome?: string;
          created_at?: string;
          employee_name?: string;
          id?: string;
          manager_comments?: string | null;
          manager_review?: string;
          metrics_snapshot?: Json;
          next_day_priorities?: string;
          report_date?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          submitted_at?: string | null;
          support_needed?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      kra_targets: {
        Row: {
          acquired_clients_target: number;
          created_at: string;
          id: string;
          month: string;
          target_bookings: number;
          target_clients_billed: number;
          target_learning_development_revenue: number;
          target_other_services_revenue: number;
          target_recruitment_revenue: number;
          target_revenue: number;
          team_member: string;
          updated_at: string;
        };
        Insert: {
          acquired_clients_target?: number;
          created_at?: string;
          id?: string;
          month: string;
          target_bookings?: number;
          target_clients_billed?: number;
          target_learning_development_revenue?: number;
          target_other_services_revenue?: number;
          target_recruitment_revenue?: number;
          target_revenue?: number;
          team_member: string;
          updated_at?: string;
        };
        Update: {
          acquired_clients_target?: number;
          created_at?: string;
          id?: string;
          month?: string;
          target_bookings?: number;
          target_clients_billed?: number;
          target_learning_development_revenue?: number;
          target_other_services_revenue?: number;
          target_recruitment_revenue?: number;
          target_revenue?: number;
          team_member?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      leads: {
        Row: {
          linkedin_url: string | null;
          performance_imported: boolean;
          converted_account_id: string | null;
          ceipal_contact_synced_at: string | null;
          ceipal_id: string | null;
          ceipal_last_synced_at: string | null;
          city: string | null;
          country: string | null;
          company_name: string;
          comment_1: string | null;
          comment_2: string | null;
          comment_3: string | null;
          comment_4: string | null;
          comment_5: string | null;
          contact_name: string | null;
          created_at: string;
          created_by: string | null;
          email: string | null;
          email_2: string | null;
          estimated_value: number | null;
          id: string;
          industry: string | null;
          age_or_dob: string | null;
          annual_salary: string | null;
          call_status: string | null;
          designation: string | null;
          last_active: string | null;
          notes: string | null;
          owner_name: string | null;
          landline: string | null;
          phone: string | null;
          phone_2: string | null;
          pg_course: string | null;
          post_pg_course: string | null;
          postal_address: string | null;
          preferred_location: string | null;
          resume_title: string | null;
          service_interest: string | null;
          source: string | null;
          status: string;
          priority: string | null;
          ug_course: string | null;
          updated_at: string;
          work_experience: string | null;
        };
        Insert: {
          linkedin_url?: string | null;
          performance_imported?: boolean;
          converted_account_id?: string | null;
          ceipal_contact_synced_at?: string | null;
          ceipal_id?: string | null;
          ceipal_last_synced_at?: string | null;
          city?: string | null;
          country?: string | null;
          company_name: string;
          comment_1?: string | null;
          comment_2?: string | null;
          comment_3?: string | null;
          comment_4?: string | null;
          comment_5?: string | null;
          contact_name?: string | null;
          created_at?: string;
          created_by?: string | null;
          created_by?: string | null;
          email?: string | null;
          email_2?: string | null;
          estimated_value?: number | null;
          id?: string;
          industry?: string | null;
          age_or_dob?: string | null;
          annual_salary?: string | null;
          call_status?: string | null;
          designation?: string | null;
          last_active?: string | null;
          notes?: string | null;
          owner_name?: string | null;
          landline?: string | null;
          phone?: string | null;
          phone_2?: string | null;
          pg_course?: string | null;
          post_pg_course?: string | null;
          postal_address?: string | null;
          preferred_location?: string | null;
          resume_title?: string | null;
          service_interest?: string | null;
          source?: string | null;
          status?: string;
          priority?: string | null;
          ug_course?: string | null;
          updated_at?: string;
          work_experience?: string | null;
        };
        Update: {
          linkedin_url?: string | null;
          performance_imported?: boolean;
          converted_account_id?: string | null;
          ceipal_contact_synced_at?: string | null;
          ceipal_id?: string | null;
          ceipal_last_synced_at?: string | null;
          city?: string | null;
          country?: string | null;
          company_name?: string;
          comment_1?: string | null;
          comment_2?: string | null;
          comment_3?: string | null;
          comment_4?: string | null;
          comment_5?: string | null;
          contact_name?: string | null;
          created_at?: string;
          email?: string | null;
          email_2?: string | null;
          estimated_value?: number | null;
          id?: string;
          industry?: string | null;
          age_or_dob?: string | null;
          annual_salary?: string | null;
          call_status?: string | null;
          designation?: string | null;
          last_active?: string | null;
          notes?: string | null;
          owner_name?: string | null;
          landline?: string | null;
          phone?: string | null;
          phone_2?: string | null;
          pg_course?: string | null;
          post_pg_course?: string | null;
          postal_address?: string | null;
          preferred_location?: string | null;
          resume_title?: string | null;
          service_interest?: string | null;
          source?: string | null;
          status?: string;
          priority?: string | null;
          ug_course?: string | null;
          updated_at?: string;
          work_experience?: string | null;
        };
        Relationships: [];
      };
      poa_entries: {
        Row: {
          source_meta: Json;
          calls_connected: number | null;
          actual_leads: number;
          actual_revenue: number;
          calls_made: number;
          clients_billed: number;
          clients_called: number;
          clients_onboarded: number;
          created_at: string;
          date: string;
          deals_closed_value: number;
          f2f_meetings: number;
          follow_up_calls_connected: number;
          id: string;
          learning_development_revenue: number;
          notes: string | null;
          other_services_revenue: number;
          proposals_shared: number;
          proposals_sent: number;
          recruitment_revenue: number;
          target_calls_connected: number;
          target_clients_onboarded: number;
          target_f2f_meetings: number;
          target_follow_up_calls: number;
          target_leads: number;
          target_proposals_shared: number;
          target_vc_meetings: number;
          team_member: string;
          updated_at: string;
          vc_meetings: number;
        };
        Insert: {
          source_meta?: Json;
          calls_connected?: number | null;
          actual_leads?: number;
          actual_revenue?: number;
          calls_made?: number;
          clients_billed?: number;
          clients_called?: number;
          clients_onboarded?: number;
          created_at?: string;
          date?: string;
          deals_closed_value?: number;
          f2f_meetings?: number;
          follow_up_calls_connected?: number;
          id?: string;
          learning_development_revenue?: number;
          notes?: string | null;
          other_services_revenue?: number;
          proposals_shared?: number;
          proposals_sent?: number;
          recruitment_revenue?: number;
          target_calls_connected?: number;
          target_clients_onboarded?: number;
          target_f2f_meetings?: number;
          target_follow_up_calls?: number;
          target_leads?: number;
          target_proposals_shared?: number;
          target_vc_meetings?: number;
          team_member: string;
          updated_at?: string;
          vc_meetings?: number;
        };
        Update: {
          source_meta?: Json;
          calls_connected?: number | null;
          actual_leads?: number;
          actual_revenue?: number;
          calls_made?: number;
          clients_billed?: number;
          clients_called?: number;
          clients_onboarded?: number;
          created_at?: string;
          date?: string;
          deals_closed_value?: number;
          f2f_meetings?: number;
          follow_up_calls_connected?: number;
          id?: string;
          learning_development_revenue?: number;
          notes?: string | null;
          other_services_revenue?: number;
          proposals_shared?: number;
          proposals_sent?: number;
          recruitment_revenue?: number;
          target_calls_connected?: number;
          target_clients_onboarded?: number;
          target_f2f_meetings?: number;
          target_follow_up_calls?: number;
          target_leads?: number;
          target_proposals_shared?: number;
          target_vc_meetings?: number;
          team_member?: string;
          updated_at?: string;
          vc_meetings?: number;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth_key: string;
          user_agent: string | null;
          platform: string | null;
          created_at: string;
          updated_at: string;
          last_success_at: string | null;
          failure_count: number;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth_key: string;
          user_agent?: string | null;
          platform?: string | null;
          created_at?: string;
          updated_at?: string;
          last_success_at?: string | null;
          failure_count?: number;
          revoked_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth_key?: string;
          user_agent?: string | null;
          platform?: string | null;
          created_at?: string;
          updated_at?: string;
          last_success_at?: string | null;
          failure_count?: number;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      trainers: {
        Row: {
          owner_name: string | null;
          bio: string | null;
          created_at: string;
          day_rate: number | null;
          email: string | null;
          expertise: string | null;
          full_name: string;
          id: string;
          phone: string | null;
          rating: number | null;
          training_type: Database["public"]["Enums"]["training_type"];
          updated_at: string;
        };
        Insert: {
          owner_name?: string | null;
          bio?: string | null;
          created_at?: string;
          day_rate?: number | null;
          email?: string | null;
          expertise?: string | null;
          full_name: string;
          id?: string;
          phone?: string | null;
          rating?: number | null;
          training_type?: Database["public"]["Enums"]["training_type"];
          updated_at?: string;
        };
        Update: {
          owner_name?: string | null;
          bio?: string | null;
          created_at?: string;
          day_rate?: number | null;
          email?: string | null;
          expertise?: string | null;
          full_name?: string;
          id?: string;
          phone?: string | null;
          rating?: number | null;
          training_type?: Database["public"]["Enums"]["training_type"];
          updated_at?: string;
        };
        Relationships: [];
      };
      training_batches: {
        Row: {
          owner_name: string | null;
          batch_code: string;
          course_topic: string | null;
          created_at: string;
          end_date: string | null;
          id: string;
          mode: string | null;
          notes: string | null;
          participants: number | null;
          request_id: string | null;
          start_date: string | null;
          status: Database["public"]["Enums"]["batch_status"];
          trainer_id: string | null;
          training_type: Database["public"]["Enums"]["training_type"];
          updated_at: string;
        };
        Insert: {
          owner_name?: string | null;
          batch_code: string;
          course_topic?: string | null;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          mode?: string | null;
          notes?: string | null;
          participants?: number | null;
          request_id?: string | null;
          start_date?: string | null;
          status?: Database["public"]["Enums"]["batch_status"];
          trainer_id?: string | null;
          training_type?: Database["public"]["Enums"]["training_type"];
          updated_at?: string;
        };
        Update: {
          owner_name?: string | null;
          batch_code?: string;
          course_topic?: string | null;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          mode?: string | null;
          notes?: string | null;
          participants?: number | null;
          request_id?: string | null;
          start_date?: string | null;
          status?: Database["public"]["Enums"]["batch_status"];
          trainer_id?: string | null;
          training_type?: Database["public"]["Enums"]["training_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "training_batches_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "training_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_batches_trainer_id_fkey";
            columns: ["trainer_id"];
            isOneToOne: false;
            referencedRelation: "trainers";
            referencedColumns: ["id"];
          },
        ];
      };
      training_requests: {
        Row: {
          account_id: string | null;
          budget: number | null;
          client_name: string | null;
          course_topic: string;
          created_at: string;
          end_date: string | null;
          id: string;
          notes: string | null;
          owner_name: string | null;
          participants: number | null;
          start_date: string | null;
          status: Database["public"]["Enums"]["training_status"];
          trainer_id: string | null;
          training_type: Database["public"]["Enums"]["training_type"];
          updated_at: string;
        };
        Insert: {
          account_id?: string | null;
          budget?: number | null;
          client_name?: string | null;
          course_topic: string;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          notes?: string | null;
          owner_name?: string | null;
          participants?: number | null;
          start_date?: string | null;
          status?: Database["public"]["Enums"]["training_status"];
          trainer_id?: string | null;
          training_type?: Database["public"]["Enums"]["training_type"];
          updated_at?: string;
        };
        Update: {
          account_id?: string | null;
          budget?: number | null;
          client_name?: string | null;
          course_topic?: string;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          notes?: string | null;
          owner_name?: string | null;
          participants?: number | null;
          start_date?: string | null;
          status?: Database["public"]["Enums"]["training_status"];
          trainer_id?: string | null;
          training_type?: Database["public"]["Enums"]["training_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "training_requests_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_requests_trainer_id_fkey";
            columns: ["trainer_id"];
            isOneToOne: false;
            referencedRelation: "trainers";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      record_crm_call_return: {
        Args: { p_call_id: string; p_left_at: string; p_returned_at: string };
        Returns: undefined;
      };
      search_crm_records: {
        Args: { p_query: string; p_owner?: string; p_limit?: number };
        Returns: {
          id: string;
          kind: string;
          title: string;
          subtitle: string;
          owner_name: string | null;
          total_count: number;
        }[];
      };
      create_client_group_with_agreement: {
        Args: { p_client: Json; p_contract?: Json | null; p_contacts?: Json };
        Returns: string;
      };
      performance_access: { Args: Record<PropertyKey, never>; Returns: boolean };
      record_proposal_share: { Args: { p_account: string; p_date: string }; Returns: undefined };
      convert_lead_to_client: { Args: { p_lead: string; p_onboarded: string }; Returns: string };
      create_client_group_with_onboarding: {
        Args: { p_client: Json; p_contract?: Json | null; p_contacts?: Json };
        Returns: string;
      };
      performance_auto_counts: {
        Args: { p_start: string; p_end: string };
        Returns: { owner_name: string; event_date: string; metrics: Json }[];
      };
      save_calendar_meetings: { Args: { p_events: Json }; Returns: number };
      save_meeting_review: {
        Args: {
          p_id: string;
          p_review_id: string;
          p_expected_updated_at: string;
          p_outcome: string;
          p_mode: string | null;
          p_notes: string;
          p_rescheduled_at?: string | null;
          p_followup_id?: string | null;
          p_followup_at?: string | null;
          p_followup_title?: string | null;
        };
        Returns: undefined;
      };
      confirm_calendar_meeting: {
        Args: { p_id: string; p_outcome: string; p_mode?: string | null };
        Returns: undefined;
      };
      create_client_group: {
        Args: { p_client: Json; p_contract: Json; p_contacts: Json };
        Returns: string;
      };
      create_client_with_contract: {
        Args: { p_client: Json; p_contract: Json };
        Returns: string;
      };
    };
    Enums: {
      activity_status: "Pending" | "In Progress" | "Completed";
      activity_type: "Task" | "Meeting" | "Call" | "Interview";
      batch_status: "Scheduled" | "In Progress" | "Completed" | "Cancelled";
      bd_stage: "New Lead" | "Pitch Scheduled" | "Proposal Sent" | "SLA Negotiation" | "SLA Signed";
      training_status:
        | "Inquiry Received"
        | "Curriculum & Quote Sent"
        | "Trainer Assigned"
        | "Batch Scheduled"
        | "Completed & Invoiced";
      training_type: "Technical" | "Soft Skills";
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
    Enums: {
      activity_status: ["Pending", "In Progress", "Completed"],
      activity_type: ["Task", "Meeting", "Call", "Interview"],
      batch_status: ["Scheduled", "In Progress", "Completed", "Cancelled"],
      bd_stage: ["New Lead", "Pitch Scheduled", "Proposal Sent", "SLA Negotiation", "SLA Signed"],
      training_status: [
        "Inquiry Received",
        "Curriculum & Quote Sent",
        "Trainer Assigned",
        "Batch Scheduled",
        "Completed & Invoiced",
      ],
      training_type: ["Technical", "Soft Skills"],
    },
  },
} as const;
