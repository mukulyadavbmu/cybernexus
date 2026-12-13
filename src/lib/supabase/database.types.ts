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
      active_study_timers: {
        Row: {
          concept_id: string;
          created_at: string;
          notes: string;
          plan_id: string | null;
          started_at: string;
          target_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          concept_id: string;
          created_at?: string;
          notes?: string;
          plan_id?: string | null;
          started_at?: string;
          target_id?: string | null;
          user_id?: string;
        };
        Update: {
          concept_id?: string;
          created_at?: string;
          notes?: string;
          plan_id?: string | null;
          started_at?: string;
          target_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "active_study_timers_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "active_study_timers_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "learning_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "active_study_timers_target_id_fkey";
            columns: ["target_id"];
            isOneToOne: false;
            referencedRelation: "learning_targets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "active_study_timers_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_events: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: string;
          metadata: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          metadata?: NonNullable<Json>;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          metadata?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "audit_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      bookmarks: {
        Row: {
          category_label: string;
          created_at: string;
          entity_id: string;
          entity_type: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          category_label?: string;
          created_at?: string;
          entity_id: string;
          entity_type: string;
          id?: string;
          user_id?: string;
        };
        Update: {
          category_label?: string;
          created_at?: string;
          entity_id?: string;
          entity_type?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bookmarks_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      concept_aliases: {
        Row: {
          alias: string;
          alias_type: string;
          concept_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          normalized_alias: string | null;
        };
        ComputedFields: never;
        Insert: {
          alias: string;
          alias_type?: string;
          concept_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          normalized_alias?: never;
        };
        Update: {
          alias?: string;
          alias_type?: string;
          concept_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          normalized_alias?: never;
        };
        Relationships: [
          {
            foreignKeyName: "concept_aliases_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_aliases_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      concept_domain_memberships: {
        Row: {
          concept_id: string;
          created_at: string;
          created_by: string | null;
          domain_id: string;
          membership_type: string;
        };
        ComputedFields: never;
        Insert: {
          concept_id: string;
          created_at?: string;
          created_by?: string | null;
          domain_id: string;
          membership_type?: string;
        };
        Update: {
          concept_id?: string;
          created_at?: string;
          created_by?: string | null;
          domain_id?: string;
          membership_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "concept_domain_memberships_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_domain_memberships_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_domain_memberships_domain_id_fkey";
            columns: ["domain_id"];
            isOneToOne: false;
            referencedRelation: "domains";
            referencedColumns: ["id"];
          },
        ];
      };
      concept_relationships: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          relationship_type: string;
          source_concept_id: string;
          target_concept_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          relationship_type: string;
          source_concept_id: string;
          target_concept_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          relationship_type?: string;
          source_concept_id?: string;
          target_concept_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "concept_relationships_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_relationships_source_concept_id_fkey";
            columns: ["source_concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_relationships_target_concept_id_fkey";
            columns: ["target_concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
        ];
      };
      concept_resources: {
        Row: {
          association_type: string;
          concept_id: string;
          created_at: string;
          created_by: string | null;
          display_order: number;
          relevance_description: string;
          resource_id: string;
        };
        ComputedFields: never;
        Insert: {
          association_type?: string;
          concept_id: string;
          created_at?: string;
          created_by?: string | null;
          display_order?: number;
          relevance_description?: string;
          resource_id: string;
        };
        Update: {
          association_type?: string;
          concept_id?: string;
          created_at?: string;
          created_by?: string | null;
          display_order?: number;
          relevance_description?: string;
          resource_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "concept_resources_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_resources_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_resources_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
        ];
      };
      concept_revisions: {
        Row: {
          author_id: string | null;
          based_on_revision_id: string | null;
          body_markdown: string;
          change_summary: string;
          concept_id: string;
          created_at: string;
          difficulty: string | null;
          estimated_minutes: number | null;
          examples: NonNullable<Json>;
          id: string;
          learning_objectives: NonNullable<Json>;
          published_at: string | null;
          published_by: string | null;
          review_notes: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          revision_number: number;
          sections: NonNullable<Json>;
          status: string;
          submitted_at: string | null;
          submitted_by: string | null;
          summary: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          based_on_revision_id?: string | null;
          body_markdown?: string;
          change_summary?: string;
          concept_id: string;
          created_at?: string;
          difficulty?: string | null;
          estimated_minutes?: number | null;
          examples?: NonNullable<Json>;
          id?: string;
          learning_objectives?: NonNullable<Json>;
          published_at?: string | null;
          published_by?: string | null;
          review_notes?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          revision_number: number;
          sections?: NonNullable<Json>;
          status?: string;
          submitted_at?: string | null;
          submitted_by?: string | null;
          summary?: string;
          title: string;
        };
        Update: {
          author_id?: string | null;
          based_on_revision_id?: string | null;
          body_markdown?: string;
          change_summary?: string;
          concept_id?: string;
          created_at?: string;
          difficulty?: string | null;
          estimated_minutes?: number | null;
          examples?: NonNullable<Json>;
          id?: string;
          learning_objectives?: NonNullable<Json>;
          published_at?: string | null;
          published_by?: string | null;
          review_notes?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          revision_number?: number;
          sections?: NonNullable<Json>;
          status?: string;
          submitted_at?: string | null;
          submitted_by?: string | null;
          summary?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "concept_revisions_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_revisions_based_on_same_concept_fk";
            columns: ["based_on_revision_id", "concept_id"];
            isOneToOne: false;
            referencedRelation: "concept_revisions";
            referencedColumns: ["id", "concept_id"];
          },
          {
            foreignKeyName: "concept_revisions_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_revisions_published_by_fkey";
            columns: ["published_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_revisions_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concept_revisions_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      concepts: {
        Row: {
          canonical_id: string;
          created_at: string;
          created_by: string | null;
          difficulty: string | null;
          estimated_minutes: number | null;
          id: string;
          name: string;
          parent_concept_id: string | null;
          primary_domain_id: string;
          published_revision_id: string | null;
          short_description: string;
          slug: string;
          status: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          canonical_id: string;
          created_at?: string;
          created_by?: string | null;
          difficulty?: string | null;
          estimated_minutes?: number | null;
          id?: string;
          name: string;
          parent_concept_id?: string | null;
          primary_domain_id: string;
          published_revision_id?: string | null;
          short_description?: string;
          slug: string;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          canonical_id?: string;
          created_at?: string;
          created_by?: string | null;
          difficulty?: string | null;
          estimated_minutes?: number | null;
          id?: string;
          name?: string;
          parent_concept_id?: string | null;
          primary_domain_id?: string;
          published_revision_id?: string | null;
          short_description?: string;
          slug?: string;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "concepts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concepts_parent_concept_id_fkey";
            columns: ["parent_concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concepts_primary_domain_id_fkey";
            columns: ["primary_domain_id"];
            isOneToOne: false;
            referencedRelation: "domains";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concepts_published_revision_same_concept_fk";
            columns: ["published_revision_id", "id"];
            isOneToOne: false;
            referencedRelation: "concept_revisions";
            referencedColumns: ["id", "concept_id"];
          },
          {
            foreignKeyName: "concepts_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      domains: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string;
          display_order: number;
          icon: string | null;
          id: string;
          name: string;
          slug: string;
          status: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string;
          display_order?: number;
          icon?: string | null;
          id?: string;
          name: string;
          slug: string;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string;
          display_order?: number;
          icon?: string | null;
          id?: string;
          name?: string;
          slug?: string;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "domains_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "domains_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ingestion_items: {
        Row: {
          canonical_url: string | null;
          created_at: string;
          duplicate_candidates: NonNullable<Json>;
          has_duplicates: boolean;
          id: string;
          job_id: string;
          normalized_payload: NonNullable<Json>;
          publish_error: string | null;
          published_at: string | null;
          published_concept_id: string | null;
          published_resource_id: string | null;
          published_revision_id: string | null;
          raw_payload: NonNullable<Json>;
          review_notes: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          row_index: number;
          slug_candidate: string | null;
          source_type: string;
          submitted_by: string;
          submitted_url: string | null;
          target_type: string;
          title_preview: string;
          updated_at: string;
          validation_errors: NonNullable<Json>;
          validation_status: string;
          workflow_status: string;
        };
        ComputedFields: never;
        Insert: {
          canonical_url?: string | null;
          created_at?: string;
          duplicate_candidates?: NonNullable<Json>;
          has_duplicates?: boolean;
          id?: string;
          job_id: string;
          normalized_payload?: NonNullable<Json>;
          publish_error?: string | null;
          published_at?: string | null;
          published_concept_id?: string | null;
          published_resource_id?: string | null;
          published_revision_id?: string | null;
          raw_payload?: NonNullable<Json>;
          review_notes?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          row_index: number;
          slug_candidate?: string | null;
          source_type: string;
          submitted_by: string;
          submitted_url?: string | null;
          target_type: string;
          title_preview: string;
          updated_at?: string;
          validation_errors?: NonNullable<Json>;
          validation_status?: string;
          workflow_status?: string;
        };
        Update: {
          canonical_url?: string | null;
          created_at?: string;
          duplicate_candidates?: NonNullable<Json>;
          has_duplicates?: boolean;
          id?: string;
          job_id?: string;
          normalized_payload?: NonNullable<Json>;
          publish_error?: string | null;
          published_at?: string | null;
          published_concept_id?: string | null;
          published_resource_id?: string | null;
          published_revision_id?: string | null;
          raw_payload?: NonNullable<Json>;
          review_notes?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          row_index?: number;
          slug_candidate?: string | null;
          source_type?: string;
          submitted_by?: string;
          submitted_url?: string | null;
          target_type?: string;
          title_preview?: string;
          updated_at?: string;
          validation_errors?: NonNullable<Json>;
          validation_status?: string;
          workflow_status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ingestion_items_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "ingestion_jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ingestion_items_published_concept_id_fkey";
            columns: ["published_concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ingestion_items_published_resource_id_fkey";
            columns: ["published_resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ingestion_items_published_revision_id_fkey";
            columns: ["published_revision_id"];
            isOneToOne: false;
            referencedRelation: "concept_revisions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ingestion_items_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ingestion_items_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ingestion_job_events: {
        Row: {
          actor_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          event_type: string;
          from_status: string | null;
          id: string;
          item_id: string | null;
          job_id: string;
          to_status: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          event_type: string;
          from_status?: string | null;
          id?: string;
          item_id?: string | null;
          job_id: string;
          to_status: string;
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          event_type?: string;
          from_status?: string | null;
          id?: string;
          item_id?: string | null;
          job_id?: string;
          to_status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ingestion_job_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ingestion_job_events_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "ingestion_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ingestion_job_events_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "ingestion_jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      ingestion_jobs: {
        Row: {
          ai_provider_label: string | null;
          approved_items: number;
          created_at: string;
          error_summary: string | null;
          failed_items: number;
          id: string;
          invalid_items: number;
          metadata: NonNullable<Json>;
          published_items: number;
          rejected_items: number;
          reviewed_by: string | null;
          source_checksum_sha256: string | null;
          source_mime_type: string | null;
          source_name: string;
          source_size_bytes: number | null;
          source_type: string;
          status: string;
          submitted_by: string;
          submitted_url: string | null;
          target_entity_type: string;
          total_items: number;
          updated_at: string;
          valid_items: number;
        };
        ComputedFields: never;
        Insert: {
          ai_provider_label?: string | null;
          approved_items?: number;
          created_at?: string;
          error_summary?: string | null;
          failed_items?: number;
          id?: string;
          invalid_items?: number;
          metadata?: NonNullable<Json>;
          published_items?: number;
          rejected_items?: number;
          reviewed_by?: string | null;
          source_checksum_sha256?: string | null;
          source_mime_type?: string | null;
          source_name?: string;
          source_size_bytes?: number | null;
          source_type: string;
          status?: string;
          submitted_by: string;
          submitted_url?: string | null;
          target_entity_type: string;
          total_items?: number;
          updated_at?: string;
          valid_items?: number;
        };
        Update: {
          ai_provider_label?: string | null;
          approved_items?: number;
          created_at?: string;
          error_summary?: string | null;
          failed_items?: number;
          id?: string;
          invalid_items?: number;
          metadata?: NonNullable<Json>;
          published_items?: number;
          rejected_items?: number;
          reviewed_by?: string | null;
          source_checksum_sha256?: string | null;
          source_mime_type?: string | null;
          source_name?: string;
          source_size_bytes?: number | null;
          source_type?: string;
          status?: string;
          submitted_by?: string;
          submitted_url?: string | null;
          target_entity_type?: string;
          total_items?: number;
          updated_at?: string;
          valid_items?: number;
        };
        Relationships: [
          {
            foreignKeyName: "ingestion_jobs_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ingestion_jobs_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      learning_estimates: {
        Row: {
          concept_id: string;
          created_at: string;
          estimated_minutes: number;
          id: string;
          source: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          concept_id: string;
          created_at?: string;
          estimated_minutes: number;
          id?: string;
          source?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          concept_id?: string;
          created_at?: string;
          estimated_minutes?: number;
          id?: string;
          source?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learning_estimates_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learning_estimates_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      learning_goals: {
        Row: {
          created_at: string;
          end_date: string;
          goal_type: string;
          id: string;
          is_active: boolean;
          period_type: string;
          start_date: string;
          target_value: number;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          end_date: string;
          goal_type: string;
          id?: string;
          is_active?: boolean;
          period_type: string;
          start_date: string;
          target_value: number;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          end_date?: string;
          goal_type?: string;
          id?: string;
          is_active?: boolean;
          period_type?: string;
          start_date?: string;
          target_value?: number;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learning_goals_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      learning_plans: {
        Row: {
          archived_at: string | null;
          completed_at: string | null;
          created_at: string;
          description: string;
          id: string;
          planned_minutes: number | null;
          priority: string;
          start_date: string | null;
          status: string;
          target_date: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          description?: string;
          id?: string;
          planned_minutes?: number | null;
          priority?: string;
          start_date?: string | null;
          status?: string;
          target_date?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          archived_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          description?: string;
          id?: string;
          planned_minutes?: number | null;
          priority?: string;
          start_date?: string | null;
          status?: string;
          target_date?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learning_plans_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      learning_targets: {
        Row: {
          completed_at: string | null;
          concept_id: string;
          created_at: string;
          display_order: number;
          estimated_minutes: number | null;
          id: string;
          notes: string;
          plan_id: string;
          priority: string;
          started_at: string | null;
          status: string;
          target_date: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          concept_id: string;
          created_at?: string;
          display_order?: number;
          estimated_minutes?: number | null;
          id?: string;
          notes?: string;
          plan_id: string;
          priority?: string;
          started_at?: string | null;
          status?: string;
          target_date?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          completed_at?: string | null;
          concept_id?: string;
          created_at?: string;
          display_order?: number;
          estimated_minutes?: number | null;
          id?: string;
          notes?: string;
          plan_id?: string;
          priority?: string;
          started_at?: string | null;
          status?: string;
          target_date?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learning_targets_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learning_targets_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "learning_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learning_targets_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          id: string;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          display_name: string;
          id: string;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      resource_categories: {
        Row: {
          created_at: string;
          description: string;
          display_order: number;
          is_active: boolean;
          key: string;
          label: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string;
          display_order?: number;
          is_active?: boolean;
          key: string;
          label: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          display_order?: number;
          is_active?: boolean;
          key?: string;
          label?: string;
        };
        Relationships: [];
      };
      resource_revisions: {
        Row: {
          access_type: string;
          author: string | null;
          canonical_url: string;
          change_summary: string;
          created_at: string;
          created_by: string | null;
          description: string;
          difficulty: string | null;
          estimated_minutes: number | null;
          id: string;
          language: string | null;
          license: string | null;
          publication_date: string | null;
          publisher: string | null;
          resource_id: string;
          resource_type_key: string;
          revision_number: number;
          source_updated_at: string | null;
          thumbnail_url: string | null;
          title: string;
          type_metadata: NonNullable<Json>;
          url: string;
        };
        ComputedFields: never;
        Insert: {
          access_type?: string;
          author?: string | null;
          canonical_url: string;
          change_summary?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          difficulty?: string | null;
          estimated_minutes?: number | null;
          id?: string;
          language?: string | null;
          license?: string | null;
          publication_date?: string | null;
          publisher?: string | null;
          resource_id: string;
          resource_type_key: string;
          revision_number: number;
          source_updated_at?: string | null;
          thumbnail_url?: string | null;
          title: string;
          type_metadata?: NonNullable<Json>;
          url: string;
        };
        Update: {
          access_type?: string;
          author?: string | null;
          canonical_url?: string;
          change_summary?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          difficulty?: string | null;
          estimated_minutes?: number | null;
          id?: string;
          language?: string | null;
          license?: string | null;
          publication_date?: string | null;
          publisher?: string | null;
          resource_id?: string;
          resource_type_key?: string;
          revision_number?: number;
          source_updated_at?: string | null;
          thumbnail_url?: string | null;
          title?: string;
          type_metadata?: NonNullable<Json>;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resource_revisions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "resource_revisions_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "resource_revisions_resource_type_key_fkey";
            columns: ["resource_type_key"];
            isOneToOne: false;
            referencedRelation: "resource_categories";
            referencedColumns: ["key"];
          },
        ];
      };
      resource_verifications: {
        Row: {
          check_outcome: string;
          checked_at: string;
          checked_by: string | null;
          from_status: string | null;
          http_status: number | null;
          id: string;
          next_review_at: string | null;
          resource_id: string;
          to_status: string;
          verification_method: string;
          verification_notes: string;
        };
        ComputedFields: never;
        Insert: {
          check_outcome?: string;
          checked_at?: string;
          checked_by?: string | null;
          from_status?: string | null;
          http_status?: number | null;
          id?: string;
          next_review_at?: string | null;
          resource_id: string;
          to_status: string;
          verification_method: string;
          verification_notes?: string;
        };
        Update: {
          check_outcome?: string;
          checked_at?: string;
          checked_by?: string | null;
          from_status?: string | null;
          http_status?: number | null;
          id?: string;
          next_review_at?: string | null;
          resource_id?: string;
          to_status?: string;
          verification_method?: string;
          verification_notes?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resource_verifications_checked_by_fkey";
            columns: ["checked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "resource_verifications_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
        ];
      };
      resources: {
        Row: {
          access_type: string;
          author: string | null;
          canonical_url: string;
          created_at: string;
          created_by: string | null;
          current_revision_id: string | null;
          description: string;
          difficulty: string | null;
          estimated_minutes: number | null;
          id: string;
          language: string | null;
          last_http_status: number | null;
          last_verification_method: string | null;
          last_verification_notes: string;
          last_verified_at: string | null;
          last_verified_by: string | null;
          license: string | null;
          next_review_at: string | null;
          normalized_doi: string | null;
          normalized_isbn: string | null;
          normalized_repo_key: string | null;
          publication_date: string | null;
          publisher: string | null;
          resource_type_key: string;
          slug: string;
          source_updated_at: string | null;
          status: string;
          thumbnail_url: string | null;
          title: string;
          type_metadata: NonNullable<Json>;
          updated_at: string;
          updated_by: string | null;
          url: string;
        };
        ComputedFields: never;
        Insert: {
          access_type?: string;
          author?: string | null;
          canonical_url: string;
          created_at?: string;
          created_by?: string | null;
          current_revision_id?: string | null;
          description?: string;
          difficulty?: string | null;
          estimated_minutes?: number | null;
          id?: string;
          language?: string | null;
          last_http_status?: number | null;
          last_verification_method?: string | null;
          last_verification_notes?: string;
          last_verified_at?: string | null;
          last_verified_by?: string | null;
          license?: string | null;
          next_review_at?: string | null;
          normalized_doi?: string | null;
          normalized_isbn?: string | null;
          normalized_repo_key?: string | null;
          publication_date?: string | null;
          publisher?: string | null;
          resource_type_key: string;
          slug: string;
          source_updated_at?: string | null;
          status?: string;
          thumbnail_url?: string | null;
          title: string;
          type_metadata?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
          url: string;
        };
        Update: {
          access_type?: string;
          author?: string | null;
          canonical_url?: string;
          created_at?: string;
          created_by?: string | null;
          current_revision_id?: string | null;
          description?: string;
          difficulty?: string | null;
          estimated_minutes?: number | null;
          id?: string;
          language?: string | null;
          last_http_status?: number | null;
          last_verification_method?: string | null;
          last_verification_notes?: string;
          last_verified_at?: string | null;
          last_verified_by?: string | null;
          license?: string | null;
          next_review_at?: string | null;
          normalized_doi?: string | null;
          normalized_isbn?: string | null;
          normalized_repo_key?: string | null;
          publication_date?: string | null;
          publisher?: string | null;
          resource_type_key?: string;
          slug?: string;
          source_updated_at?: string | null;
          status?: string;
          thumbnail_url?: string | null;
          title?: string;
          type_metadata?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resources_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "resources_current_revision_fkey";
            columns: ["current_revision_id"];
            isOneToOne: false;
            referencedRelation: "resource_revisions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "resources_last_verified_by_fkey";
            columns: ["last_verified_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "resources_resource_type_key_fkey";
            columns: ["resource_type_key"];
            isOneToOne: false;
            referencedRelation: "resource_categories";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "resources_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      revision_workflow_events: {
        Row: {
          actor_id: string | null;
          comment: string;
          concept_id: string;
          created_at: string;
          event_type: string;
          from_status: string | null;
          id: string;
          revision_id: string;
          to_status: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          comment?: string;
          concept_id: string;
          created_at?: string;
          event_type: string;
          from_status?: string | null;
          id?: string;
          revision_id: string;
          to_status: string;
        };
        Update: {
          actor_id?: string | null;
          comment?: string;
          concept_id?: string;
          created_at?: string;
          event_type?: string;
          from_status?: string | null;
          id?: string;
          revision_id?: string;
          to_status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "revision_workflow_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "revision_workflow_events_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "revision_workflow_events_revision_id_fkey";
            columns: ["revision_id"];
            isOneToOne: false;
            referencedRelation: "concept_revisions";
            referencedColumns: ["id"];
          },
        ];
      };
      roles: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          key: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string;
          id?: string;
          key: string;
          name: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          key?: string;
          name?: string;
        };
        Relationships: [];
      };
      search_document_domains: {
        Row: {
          domain_id: string;
          search_document_id: string;
        };
        ComputedFields: never;
        Insert: {
          domain_id: string;
          search_document_id: string;
        };
        Update: {
          domain_id?: string;
          search_document_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "search_document_domains_domain_id_fkey";
            columns: ["domain_id"];
            isOneToOne: false;
            referencedRelation: "domains";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "search_document_domains_search_document_id_fkey";
            columns: ["search_document_id"];
            isOneToOne: false;
            referencedRelation: "search_documents";
            referencedColumns: ["id"];
          },
        ];
      };
      search_documents: {
        Row: {
          access_type: string | null;
          aliases_list: NonNullable<Json>;
          aliases_text: string;
          body_text: string;
          canonical_identifier: string | null;
          destination_route: string;
          difficulty: string | null;
          domain_labels: NonNullable<Json>;
          entity_id: string;
          entity_type: string;
          entity_updated_at: string;
          id: string;
          indexed_at: string;
          metadata_text: string;
          published_revision_id: string | null;
          resource_type_key: string | null;
          resource_type_label: string | null;
          search_vector: unknown;
          slug: string;
          summary: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          access_type?: string | null;
          aliases_list?: NonNullable<Json>;
          aliases_text?: string;
          body_text?: string;
          canonical_identifier?: string | null;
          destination_route: string;
          difficulty?: string | null;
          domain_labels?: NonNullable<Json>;
          entity_id: string;
          entity_type: string;
          entity_updated_at?: string;
          id?: string;
          indexed_at?: string;
          metadata_text?: string;
          published_revision_id?: string | null;
          resource_type_key?: string | null;
          resource_type_label?: string | null;
          search_vector: unknown;
          slug: string;
          summary?: string;
          title: string;
        };
        Update: {
          access_type?: string | null;
          aliases_list?: NonNullable<Json>;
          aliases_text?: string;
          body_text?: string;
          canonical_identifier?: string | null;
          destination_route?: string;
          difficulty?: string | null;
          domain_labels?: NonNullable<Json>;
          entity_id?: string;
          entity_type?: string;
          entity_updated_at?: string;
          id?: string;
          indexed_at?: string;
          metadata_text?: string;
          published_revision_id?: string | null;
          resource_type_key?: string | null;
          resource_type_label?: string | null;
          search_vector?: unknown;
          slug?: string;
          summary?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "search_documents_resource_type_key_fkey";
            columns: ["resource_type_key"];
            isOneToOne: false;
            referencedRelation: "resource_categories";
            referencedColumns: ["key"];
          },
        ];
      };
      search_ranking_config: {
        Row: {
          config_key: string;
          exact_alias_weight: number;
          exact_identifier_or_slug_weight: number;
          exact_title_weight: number;
          fts_weight: number;
          min_trigram_similarity: number;
          recency_tiebreaker_weight: number;
          title_prefix_weight: number;
          title_substring_weight: number;
          trigram_alias_weight: number;
          trigram_title_weight: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          config_key?: string;
          exact_alias_weight?: number;
          exact_identifier_or_slug_weight?: number;
          exact_title_weight?: number;
          fts_weight?: number;
          min_trigram_similarity?: number;
          recency_tiebreaker_weight?: number;
          title_prefix_weight?: number;
          title_substring_weight?: number;
          trigram_alias_weight?: number;
          trigram_title_weight?: number;
          updated_at?: string;
        };
        Update: {
          config_key?: string;
          exact_alias_weight?: number;
          exact_identifier_or_slug_weight?: number;
          exact_title_weight?: number;
          fts_weight?: number;
          min_trigram_similarity?: number;
          recency_tiebreaker_weight?: number;
          title_prefix_weight?: number;
          title_substring_weight?: number;
          trigram_alias_weight?: number;
          trigram_title_weight?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      study_sessions: {
        Row: {
          concept_id: string;
          created_at: string;
          duration_minutes: number;
          ended_at: string | null;
          id: string;
          notes: string;
          plan_id: string | null;
          session_date: string;
          started_at: string | null;
          target_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          concept_id: string;
          created_at?: string;
          duration_minutes: number;
          ended_at?: string | null;
          id?: string;
          notes?: string;
          plan_id?: string | null;
          session_date: string;
          started_at?: string | null;
          target_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          concept_id?: string;
          created_at?: string;
          duration_minutes?: number;
          ended_at?: string | null;
          id?: string;
          notes?: string;
          plan_id?: string | null;
          session_date?: string;
          started_at?: string | null;
          target_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "study_sessions_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "study_sessions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "learning_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "study_sessions_target_id_fkey";
            columns: ["target_id"];
            isOneToOne: false;
            referencedRelation: "learning_targets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "study_sessions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_notes: {
        Row: {
          body_markdown: string;
          concept_id: string | null;
          created_at: string;
          domain_id: string | null;
          id: string;
          plan_id: string | null;
          resource_id: string | null;
          tags: string[];
          target_id: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body_markdown?: string;
          concept_id?: string | null;
          created_at?: string;
          domain_id?: string | null;
          id?: string;
          plan_id?: string | null;
          resource_id?: string | null;
          tags?: string[];
          target_id?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          body_markdown?: string;
          concept_id?: string | null;
          created_at?: string;
          domain_id?: string | null;
          id?: string;
          plan_id?: string | null;
          resource_id?: string | null;
          tags?: string[];
          target_id?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_notes_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_notes_domain_id_fkey";
            columns: ["domain_id"];
            isOneToOne: false;
            referencedRelation: "domains";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_notes_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "learning_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_notes_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_notes_target_id_fkey";
            columns: ["target_id"];
            isOneToOne: false;
            referencedRelation: "learning_targets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_notes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_progress: {
        Row: {
          completed_at: string | null;
          concept_id: string;
          started_at: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          concept_id: string;
          started_at?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          completed_at?: string | null;
          concept_id?: string;
          started_at?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_progress_concept_id_fkey";
            columns: ["concept_id"];
            isOneToOne: false;
            referencedRelation: "concepts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_progress_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          assigned_at: string;
          assigned_by: string | null;
          id: string;
          role_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_at?: string;
          assigned_by?: string | null;
          id?: string;
          role_id: string;
          user_id: string;
        };
        Update: {
          assigned_at?: string;
          assigned_by?: string | null;
          id?: string;
          role_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_roles_role_id_fkey";
            columns: ["role_id"];
            isOneToOne: false;
            referencedRelation: "roles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      check_concept_prerequisites: {
        Args: { p_concept_id: string };
        Returns: {
          is_available: boolean;
          is_completed: boolean;
          prerequisite_concept_id: string;
          prerequisite_name: string;
          prerequisite_slug: string;
          relationship_type: string;
          user_status: string;
        }[];
      };
      check_ingestion_duplicates: { Args: { p_items: Json }; Returns: Json };
      create_concept_revision: {
        Args: {
          p_based_on_revision_id?: string;
          p_body_markdown?: string;
          p_change_summary?: string;
          p_concept_id: string;
          p_difficulty?: string;
          p_estimated_minutes?: number;
          p_examples?: Json;
          p_learning_objectives?: Json;
          p_sections?: Json;
          p_summary?: string;
          p_title: string;
        };
        Returns: {
          author_id: string | null;
          based_on_revision_id: string | null;
          body_markdown: string;
          change_summary: string;
          concept_id: string;
          created_at: string;
          difficulty: string | null;
          estimated_minutes: number | null;
          examples: NonNullable<Json>;
          id: string;
          learning_objectives: NonNullable<Json>;
          published_at: string | null;
          published_by: string | null;
          review_notes: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          revision_number: number;
          sections: NonNullable<Json>;
          status: string;
          submitted_at: string | null;
          submitted_by: string | null;
          summary: string;
          title: string;
        };
        SetofOptions: {
          from: "*";
          to: "concept_revisions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_resource: {
        Args: {
          p_access_type?: string;
          p_author?: string;
          p_concept_ids?: string[];
          p_description?: string;
          p_difficulty?: string;
          p_estimated_minutes?: number;
          p_language?: string;
          p_license?: string;
          p_publication_date?: string;
          p_publisher?: string;
          p_resource_type_key: string;
          p_slug: string;
          p_source_updated_at?: string;
          p_thumbnail_url?: string;
          p_title: string;
          p_type_metadata?: Json;
          p_url: string;
        };
        Returns: {
          access_type: string;
          author: string | null;
          canonical_url: string;
          created_at: string;
          created_by: string | null;
          current_revision_id: string | null;
          description: string;
          difficulty: string | null;
          estimated_minutes: number | null;
          id: string;
          language: string | null;
          last_http_status: number | null;
          last_verification_method: string | null;
          last_verification_notes: string;
          last_verified_at: string | null;
          last_verified_by: string | null;
          license: string | null;
          next_review_at: string | null;
          normalized_doi: string | null;
          normalized_isbn: string | null;
          normalized_repo_key: string | null;
          publication_date: string | null;
          publisher: string | null;
          resource_type_key: string;
          slug: string;
          source_updated_at: string | null;
          status: string;
          thumbnail_url: string | null;
          title: string;
          type_metadata: NonNullable<Json>;
          updated_at: string;
          updated_by: string | null;
          url: string;
        };
        SetofOptions: {
          from: "*";
          to: "resources";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      evaluate_learning_goals: {
        Args: { p_as_of?: string };
        Returns: {
          actual_value: number;
          completion_pct: number;
          created_at: string;
          delta_value: number;
          end_date: string;
          goal_type: string;
          id: string;
          is_achieved: boolean;
          is_active: boolean;
          period_type: string;
          remaining_value: number;
          start_date: string;
          target_value: number;
          title: string;
          updated_at: string;
          user_timezone: string;
        }[];
      };
      find_resource_duplicate_candidates: {
        Args: {
          p_doi?: string;
          p_exclude_resource_id?: string;
          p_isbn?: string;
          p_repo_host?: string;
          p_repo_name?: string;
          p_repo_owner?: string;
          p_title?: string;
          p_url: string;
        };
        Returns: {
          canonical_url: string;
          match_reason: string;
          resource_id: string;
          resource_type_key: string;
          slug: string;
          status: string;
          title: string;
          url: string;
        }[];
      };
      get_admin_activity_summary: { Args: Record<PropertyKey, never>; Returns: Json };
      get_concept_ancestors: {
        Args: { p_concept_id: string };
        Returns: {
          depth: number;
          id: string;
          name: string;
          parent_concept_id: string;
          slug: string;
          status: string;
        }[];
      };
      get_learning_dashboard_summary: {
        Args: { p_as_of?: string };
        Returns: {
          active_plans_count: number;
          archived_plans_count: number;
          completed_plans_count: number;
          concepts_blocked_count: number;
          concepts_completed_count: number;
          concepts_in_progress_count: number;
          concepts_not_started_count: number;
          concepts_paused_count: number;
          daily_series: Json;
          local_today: string;
          month_end: string;
          month_start: string;
          month_study_minutes: number;
          paused_plans_count: number;
          planned_plans_count: number;
          planned_topics_count: number;
          total_planned_minutes: number;
          total_remaining_minutes: number;
          total_study_minutes: number;
          trailing_28d_active_days: number;
          trailing_28d_minutes: number;
          trailing_28d_session_count: number;
          user_timezone: string;
          week_end: string;
          week_start: string;
          week_study_minutes: number;
        }[];
      };
      list_domain_resources: {
        Args: {
          p_access_type?: string;
          p_difficulty?: string;
          p_domain_id: string;
          p_limit?: number;
          p_offset?: number;
          p_resource_type?: string;
        };
        Returns: {
          access_type: string;
          author: string;
          canonical_url: string;
          description: string;
          difficulty: string;
          estimated_minutes: number;
          id: string;
          language: string;
          last_verified_at: string;
          publisher: string;
          resource_type_key: string;
          slug: string;
          status: string;
          title: string;
          total_count: number;
          updated_at: string;
          url: string;
        }[];
      };
      list_learning_plan_summaries: {
        Args: Record<PropertyKey, never>;
        Returns: {
          actual_minutes: number;
          archived_at: string;
          blocked_target_count: number;
          completed_at: string;
          completed_target_count: number;
          created_at: string;
          derived_planned_minutes: number;
          description: string;
          id: string;
          in_progress_target_count: number;
          not_started_target_count: number;
          paused_target_count: number;
          planned_minutes_override: number;
          priority: string;
          remaining_minutes: number;
          start_date: string;
          status: string;
          target_count: number;
          target_date: string;
          time_progress_pct: number;
          title: string;
          topic_completion_pct: number;
          updated_at: string;
        }[];
      };
      list_plan_targets_detailed: {
        Args: { p_plan_id: string };
        Returns: {
          actual_minutes: number;
          completed_at: string;
          concept_canonical_id: string;
          concept_id: string;
          concept_is_available: boolean;
          concept_name: string;
          concept_slug: string;
          created_at: string;
          display_order: number;
          estimate_source: string;
          explicit_estimated_minutes: number;
          id: string;
          incomplete_prerequisite_count: number;
          notes: string;
          plan_id: string;
          prerequisites: Json;
          priority: string;
          remaining_minutes: number;
          resolved_estimated_minutes: number;
          started_at: string;
          status: string;
          target_date: string;
          updated_at: string;
          user_concept_status: string;
        }[];
      };
      list_user_bookmarks: {
        Args: { p_entity_type?: string };
        Returns: {
          category_label: string;
          created_at: string;
          destination_route: string;
          entity_id: string;
          entity_slug: string;
          entity_title: string;
          entity_type: string;
          id: string;
          is_available: boolean;
        }[];
      };
      log_resource_duplicate_resolution: {
        Args: {
          p_candidate_resource_id: string;
          p_notes?: string;
          p_resolution: string;
          p_resource_id: string;
        };
        Returns: undefined;
      };
      publish_concept_revision: {
        Args: { p_comment?: string; p_revision_id: string };
        Returns: {
          author_id: string | null;
          based_on_revision_id: string | null;
          body_markdown: string;
          change_summary: string;
          concept_id: string;
          created_at: string;
          difficulty: string | null;
          estimated_minutes: number | null;
          examples: NonNullable<Json>;
          id: string;
          learning_objectives: NonNullable<Json>;
          published_at: string | null;
          published_by: string | null;
          review_notes: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          revision_number: number;
          sections: NonNullable<Json>;
          status: string;
          submitted_at: string | null;
          submitted_by: string | null;
          summary: string;
          title: string;
        };
        SetofOptions: {
          from: "*";
          to: "concept_revisions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      publish_ingestion_items: {
        Args: { p_destination_mode?: string; p_ignore_duplicates?: boolean; p_item_ids: string[] };
        Returns: Json;
      };
      rebuild_search_documents: { Args: Record<PropertyKey, never>; Returns: number };
      reorder_learning_targets: {
        Args: { p_plan_id: string; p_target_ids: string[] };
        Returns: number;
      };
      resolve_concept_by_alias: {
        Args: { p_alias: string };
        Returns: {
          alias: string;
          alias_type: string;
          concept_id: string;
          name: string;
          slug: string;
        }[];
      };
      review_ingestion_items: {
        Args: { p_decision: string; p_item_ids: string[]; p_review_notes?: string };
        Returns: {
          canonical_url: string | null;
          created_at: string;
          duplicate_candidates: NonNullable<Json>;
          has_duplicates: boolean;
          id: string;
          job_id: string;
          normalized_payload: NonNullable<Json>;
          publish_error: string | null;
          published_at: string | null;
          published_concept_id: string | null;
          published_resource_id: string | null;
          published_revision_id: string | null;
          raw_payload: NonNullable<Json>;
          review_notes: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          row_index: number;
          slug_candidate: string | null;
          source_type: string;
          submitted_by: string;
          submitted_url: string | null;
          target_type: string;
          title_preview: string;
          updated_at: string;
          validation_errors: NonNullable<Json>;
          validation_status: string;
          workflow_status: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "ingestion_items";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      rollback_concept_revision: {
        Args: { p_change_summary?: string; p_source_revision_id: string };
        Returns: {
          author_id: string | null;
          based_on_revision_id: string | null;
          body_markdown: string;
          change_summary: string;
          concept_id: string;
          created_at: string;
          difficulty: string | null;
          estimated_minutes: number | null;
          examples: NonNullable<Json>;
          id: string;
          learning_objectives: NonNullable<Json>;
          published_at: string | null;
          published_by: string | null;
          review_notes: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          revision_number: number;
          sections: NonNullable<Json>;
          status: string;
          submitted_at: string | null;
          submitted_by: string | null;
          summary: string;
          title: string;
        };
        SetofOptions: {
          from: "*";
          to: "concept_revisions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      search_knowledge: {
        Args: {
          p_access_types?: string[];
          p_difficulty?: string[];
          p_domain_ids?: string[];
          p_entity_types?: string[];
          p_page?: number;
          p_page_size?: number;
          p_query: string;
          p_resource_types?: string[];
          p_sort_by?: string;
        };
        Returns: {
          access_type: string;
          aliases_list: Json;
          canonical_identifier: string;
          destination_route: string;
          difficulty: string;
          domain_labels: Json;
          entity_id: string;
          entity_type: string;
          entity_updated_at: string;
          id: string;
          match_context: string;
          relevance_score: number;
          resource_type_key: string;
          resource_type_label: string;
          slug: string;
          snippet: string;
          summary: string;
          title: string;
          total_count: number;
        }[];
      };
      submit_ingestion_job: {
        Args: {
          p_ai_provider_label?: string;
          p_items?: Json;
          p_source_checksum_sha256?: string;
          p_source_mime_type?: string;
          p_source_name?: string;
          p_source_size_bytes?: number;
          p_source_type: string;
          p_submitted_url?: string;
          p_target_entity_type: string;
        };
        Returns: Json;
      };
      suggest_knowledge: {
        Args: { p_limit?: number; p_query: string };
        Returns: {
          destination_route: string;
          entity_id: string;
          entity_type: string;
          match_kind: string;
          slug: string;
          subtitle: string;
          title: string;
        }[];
      };
      transition_revision_status: {
        Args: { p_comment?: string; p_revision_id: string; p_target_status: string };
        Returns: {
          author_id: string | null;
          based_on_revision_id: string | null;
          body_markdown: string;
          change_summary: string;
          concept_id: string;
          created_at: string;
          difficulty: string | null;
          estimated_minutes: number | null;
          examples: NonNullable<Json>;
          id: string;
          learning_objectives: NonNullable<Json>;
          published_at: string | null;
          published_by: string | null;
          review_notes: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          revision_number: number;
          sections: NonNullable<Json>;
          status: string;
          submitted_at: string | null;
          submitted_by: string | null;
          summary: string;
          title: string;
        };
        SetofOptions: {
          from: "*";
          to: "concept_revisions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      update_resource_metadata: {
        Args: {
          p_access_type?: string;
          p_author?: string;
          p_change_summary?: string;
          p_description?: string;
          p_difficulty?: string;
          p_estimated_minutes?: number;
          p_language?: string;
          p_license?: string;
          p_publication_date?: string;
          p_publisher?: string;
          p_resource_id: string;
          p_resource_type_key: string;
          p_slug: string;
          p_source_updated_at?: string;
          p_thumbnail_url?: string;
          p_title: string;
          p_type_metadata?: Json;
          p_url: string;
        };
        Returns: {
          access_type: string;
          author: string | null;
          canonical_url: string;
          created_at: string;
          created_by: string | null;
          current_revision_id: string | null;
          description: string;
          difficulty: string | null;
          estimated_minutes: number | null;
          id: string;
          language: string | null;
          last_http_status: number | null;
          last_verification_method: string | null;
          last_verification_notes: string;
          last_verified_at: string | null;
          last_verified_by: string | null;
          license: string | null;
          next_review_at: string | null;
          normalized_doi: string | null;
          normalized_isbn: string | null;
          normalized_repo_key: string | null;
          publication_date: string | null;
          publisher: string | null;
          resource_type_key: string;
          slug: string;
          source_updated_at: string | null;
          status: string;
          thumbnail_url: string | null;
          title: string;
          type_metadata: NonNullable<Json>;
          updated_at: string;
          updated_by: string | null;
          url: string;
        };
        SetofOptions: {
          from: "*";
          to: "resources";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      verify_resource: {
        Args: {
          p_check_outcome?: string;
          p_http_status?: number;
          p_next_review_at?: string;
          p_resource_id: string;
          p_target_status: string;
          p_verification_method?: string;
          p_verification_notes?: string;
        };
        Returns: {
          access_type: string;
          author: string | null;
          canonical_url: string;
          created_at: string;
          created_by: string | null;
          current_revision_id: string | null;
          description: string;
          difficulty: string | null;
          estimated_minutes: number | null;
          id: string;
          language: string | null;
          last_http_status: number | null;
          last_verification_method: string | null;
          last_verification_notes: string;
          last_verified_at: string | null;
          last_verified_by: string | null;
          license: string | null;
          next_review_at: string | null;
          normalized_doi: string | null;
          normalized_isbn: string | null;
          normalized_repo_key: string | null;
          publication_date: string | null;
          publisher: string | null;
          resource_type_key: string;
          slug: string;
          source_updated_at: string | null;
          status: string;
          thumbnail_url: string | null;
          title: string;
          type_metadata: NonNullable<Json>;
          updated_at: string;
          updated_by: string | null;
          url: string;
        };
        SetofOptions: {
          from: "*";
          to: "resources";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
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
    Enums: {},
  },
} as const;
