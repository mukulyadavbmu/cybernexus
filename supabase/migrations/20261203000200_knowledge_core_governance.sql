-- Phase 4.3: Knowledge Core & Content Governance
-- Implements arbitrary-depth recursive concepts, cross-domain memberships, aliases,
-- typed relationships, immutable content revisions, governance workflow, rollback,
-- cycle prevention, audit events, and strict RLS under SRS v1.0 roles (learner, administrator).

-- 1. Top-level knowledge domains (extensible; seeded with the 30 SRS v1.0 domains)
CREATE TABLE public.domains (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NULL CHECK (icon IS NULL OR char_length(btrim(icon)) BETWEEN 1 AND 64),
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX domains_status_order_idx ON public.domains (status, display_order, name);

-- 2. Canonical concepts with arbitrary-depth self-referencing parent
CREATE TABLE public.concepts (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  canonical_id TEXT NOT NULL UNIQUE CHECK (canonical_id ~ '^[a-zA-Z0-9][a-zA-Z0-9._:-]{1,99}$'),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 160),
  short_description TEXT NOT NULL DEFAULT '',
  parent_concept_id UUID NULL REFERENCES public.concepts(id) ON DELETE RESTRICT,
  primary_domain_id UUID NOT NULL REFERENCES public.domains(id) ON DELETE RESTRICT,
  published_revision_id UUID NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'under_review', 'verified', 'published', 'needs_updating', 'archived')
  ),
  difficulty TEXT NULL CHECK (
    difficulty IS NULL OR difficulty IN ('beginner', 'intermediate', 'advanced', 'research')
  ),
  estimated_minutes INTEGER NULL CHECK (estimated_minutes IS NULL OR estimated_minutes >= 0),
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT concepts_no_self_parent CHECK (parent_concept_id IS NULL OR parent_concept_id <> id),
  CONSTRAINT concepts_published_requires_revision CHECK (
    status <> 'published' OR published_revision_id IS NOT NULL
  )
);

CREATE INDEX concepts_parent_idx ON public.concepts (parent_concept_id);
CREATE INDEX concepts_primary_domain_idx ON public.concepts (primary_domain_id);
CREATE INDEX concepts_status_idx ON public.concepts (status);

-- 3. Many-to-many cross-domain concept memberships
CREATE TABLE public.concept_domain_memberships (
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  domain_id UUID NOT NULL REFERENCES public.domains(id) ON DELETE RESTRICT,
  membership_type TEXT NOT NULL DEFAULT 'secondary' CHECK (membership_type IN ('primary', 'secondary')),
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (concept_id, domain_id)
);

CREATE UNIQUE INDEX concept_domain_primary_unique_idx
  ON public.concept_domain_memberships (concept_id)
  WHERE membership_type = 'primary';

CREATE INDEX concept_domain_memberships_domain_idx
  ON public.concept_domain_memberships (domain_id, concept_id);

-- 4. Concept aliases (acronyms, abbreviations, synonyms, former names)
CREATE TABLE public.concept_aliases (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  alias TEXT NOT NULL CHECK (char_length(btrim(alias)) BETWEEN 1 AND 120),
  normalized_alias TEXT GENERATED ALWAYS AS (lower(btrim(alias))) STORED,
  alias_type TEXT NOT NULL DEFAULT 'synonym' CHECK (
    alias_type IN ('acronym', 'abbreviation', 'synonym', 'former_name', 'common_term')
  ),
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT concept_aliases_unique_per_concept UNIQUE (concept_id, normalized_alias)
);

CREATE INDEX concept_aliases_normalized_idx ON public.concept_aliases (normalized_alias);
CREATE INDEX concept_aliases_concept_idx ON public.concept_aliases (concept_id);

-- 5. Typed non-hierarchical concept relationships
CREATE TABLE public.concept_relationships (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  source_concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  target_concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL CHECK (
    relationship_type IN (
      'prerequisite',
      'related_to',
      'parent_context',
      'part_of',
      'implements',
      'depends_on',
      'alternative_to',
      'extends'
    )
  ),
  description TEXT NOT NULL DEFAULT '',
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT concept_relationships_no_self_edge CHECK (source_concept_id <> target_concept_id),
  CONSTRAINT concept_relationships_unique_edge UNIQUE (
    source_concept_id,
    target_concept_id,
    relationship_type
  )
);

CREATE INDEX concept_relationships_source_idx
  ON public.concept_relationships (source_concept_id, relationship_type);
CREATE INDEX concept_relationships_target_idx
  ON public.concept_relationships (target_concept_id, relationship_type);

-- 6. Immutable concept content revisions
CREATE TABLE public.concept_revisions (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE RESTRICT,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  based_on_revision_id UUID NULL,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 200),
  summary TEXT NOT NULL DEFAULT '',
  body_markdown TEXT NOT NULL DEFAULT '',
  sections JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (pg_catalog.jsonb_typeof(sections) = 'array'),
  learning_objectives JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (
    pg_catalog.jsonb_typeof(learning_objectives) = 'array'
  ),
  examples JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (pg_catalog.jsonb_typeof(examples) = 'array'),
  difficulty TEXT NULL CHECK (
    difficulty IS NULL OR difficulty IN ('beginner', 'intermediate', 'advanced', 'research')
  ),
  estimated_minutes INTEGER NULL CHECK (estimated_minutes IS NULL OR estimated_minutes >= 0),
  change_summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN (
      'draft',
      'under_review',
      'verified',
      'published',
      'needs_updating',
      'rejected',
      'archived'
    )
  ),
  author_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  submitted_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ NULL,
  reviewed_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ NULL,
  review_notes TEXT NOT NULL DEFAULT '',
  published_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT concept_revisions_concept_num_unique UNIQUE (concept_id, revision_number),
  CONSTRAINT concept_revisions_id_concept_unique UNIQUE (id, concept_id),
  CONSTRAINT concept_revisions_based_on_same_concept_fk FOREIGN KEY (
    based_on_revision_id,
    concept_id
  ) REFERENCES public.concept_revisions (id, concept_id) DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX concept_revisions_concept_status_idx
  ON public.concept_revisions (concept_id, status, revision_number DESC);
CREATE INDEX concept_revisions_status_idx ON public.concept_revisions (status, created_at DESC);

-- Composite FK ensuring a concept's published_revision_id always belongs to that same concept
ALTER TABLE public.concepts
  ADD CONSTRAINT concepts_published_revision_same_concept_fk
  FOREIGN KEY (published_revision_id, id)
  REFERENCES public.concept_revisions (id, concept_id)
  DEFERRABLE INITIALLY DEFERRED;

-- 7. Append-only revision governance workflow events
CREATE TABLE public.revision_workflow_events (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  revision_id UUID NOT NULL REFERENCES public.concept_revisions(id) ON DELETE RESTRICT,
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE RESTRICT,
  actor_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  from_status TEXT NULL,
  to_status TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'draft_created',
      'draft_updated',
      'submitted_for_review',
      'verified',
      'rejected',
      'published',
      'needs_updating_flagged',
      'archived',
      'reopened_to_draft',
      'rollback_created'
    )
  ),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX revision_workflow_events_revision_idx
  ON public.revision_workflow_events (revision_id, created_at DESC);
CREATE INDEX revision_workflow_events_concept_idx
  ON public.revision_workflow_events (concept_id, created_at DESC);

-- 8. Seed initial 30 approved SRS v1.0 knowledge domains
INSERT INTO public.domains (name, slug, description, icon, display_order, status)
VALUES
  ('Computer Science Fundamentals', 'computer-science-fundamentals', 'Core algorithms, data structures, computation models, and theoretical foundations.', 'cpu', 1, 'published'),
  ('Computer Architecture', 'computer-architecture', 'Instruction sets, CPU pipelines, caches, memory buses, and hardware execution.', 'circuit-board', 2, 'published'),
  ('Operating Systems Internals', 'operating-systems-internals', 'Kernels, virtual memory, process scheduling, syscalls, and file systems.', 'terminal', 3, 'published'),
  ('Networking and Network Security', 'networking-and-network-security', 'Protocol stacks, routing, packet analysis, firewalls, and network defense.', 'network', 4, 'published'),
  ('Web and API Security', 'web-and-api-security', 'HTTP internals, browser security models, authentication, and API vulnerabilities.', 'globe', 5, 'published'),
  ('Application Security Engineering', 'application-security-engineering', 'Secure SDLC, threat modeling, static/dynamic analysis, and secure design.', 'shield-check', 6, 'published'),
  ('Cloud and Container Security', 'cloud-and-container-security', 'IAM, control planes, Kubernetes isolation, and cloud infrastructure hardening.', 'cloud', 7, 'published'),
  ('Identity and Access Security', 'identity-and-access-security', 'Authentication protocols, authorization models, federation, and directory security.', 'key-round', 8, 'published'),
  ('Offensive Security and Red Teaming', 'offensive-security-and-red-teaming', 'Adversary emulation, authorized penetration testing, and attack path analysis.', 'crosshair', 9, 'published'),
  ('Defensive Security and Blue Teaming', 'defensive-security-and-blue-teaming', 'Detection engineering, SIEM telemetry, containment, and security monitoring.', 'shield', 10, 'published'),
  ('Malware Analysis and Reverse Engineering', 'malware-analysis-and-reverse-engineering', 'Static and dynamic binary analysis, disassembly, decompilation, and unpacking.', 'bug', 11, 'published'),
  ('Exploit Development', 'exploit-development', 'Memory corruption primitives, mitigations, shellcoding, and exploit reliability.', 'zap', 12, 'published'),
  ('Vulnerability Research', 'vulnerability-research', 'Fuzzing, root-cause analysis, patch diffing, and variant discovery.', 'search', 13, 'published'),
  ('IoT and Embedded Systems Security', 'iot-and-embedded-systems-security', 'Firmware extraction, RTOS internals, bootloaders, and embedded interfaces.', 'chip', 14, 'published'),
  ('Hardware and Silicon Security', 'hardware-and-silicon-security', 'Side-channel analysis, fault injection, JTAG/SWD, and silicon root of trust.', 'microchip', 15, 'published'),
  ('Wireless and RF Security', 'wireless-and-rf-security', 'Wi-Fi, Bluetooth, cellular, SDR analysis, and radio protocol security.', 'radio', 16, 'published'),
  ('Mobile Security', 'mobile-security', 'Android and iOS sandboxing, binary instrumentation, and mobile app security.', 'smartphone', 17, 'published'),
  ('Automotive Security', 'automotive-security', 'CAN bus, ECU security, V2X communications, and vehicle diagnostics.', 'car', 18, 'published'),
  ('Industrial and OT Security', 'industrial-and-ot-security', 'ICS/SCADA architectures, PLC security, and Purdue model segmentation.', 'factory', 19, 'published'),
  ('Cryptography and Post-Quantum Cryptography', 'cryptography-and-post-quantum-cryptography', 'Symmetric/asymmetric primitives, PKI, zero-knowledge proofs, and PQC schemes.', 'lock', 20, 'published'),
  ('Digital Forensics and Incident Response', 'digital-forensics-and-incident-response', 'Evidence acquisition, memory/disk forensics, timeline analysis, and recovery.', 'file-search', 21, 'published'),
  ('Threat Intelligence and OSINT', 'threat-intelligence-and-osint', 'Adversary tracking, ATT&CK mapping, indicator analysis, and open-source collection.', 'radar', 22, 'published'),
  ('AI and Machine Learning Security', 'ai-and-machine-learning-security', 'Adversarial ML, prompt injection, model governance, and AI system safety.', 'brain', 23, 'published'),
  ('Blockchain and Web3 Security', 'blockchain-and-web3-security', 'Consensus security, smart contract auditing, and cryptographic ledger risks.', 'blocks', 24, 'published'),
  ('Governance, Risk and Compliance', 'governance-risk-and-compliance', 'Security frameworks, risk assessment, audit controls, and regulatory compliance.', 'scale', 25, 'published'),
  ('Electronics and Electrical Engineering', 'electronics-and-electrical-engineering', 'Analog/digital circuits, signal integrity, microcontrollers, and logic design.', 'activity', 26, 'published'),
  ('Programming and Software Engineering', 'programming-and-software-engineering', 'Systems languages, concurrency, compilers, memory models, and clean architecture.', 'code', 27, 'published'),
  ('Mathematics for Cybersecurity', 'mathematics-for-cybersecurity', 'Number theory, discrete math, probability, linear algebra, and information theory.', 'sigma', 28, 'published'),
  ('Quantum Computing and Quantum Security', 'quantum-computing-and-quantum-security', 'Qubits, quantum algorithms, QKD, and cryptographic transition implications.', 'atom', 29, 'published'),
  ('Emerging Technology and Specialised Security', 'emerging-technology-and-specialised-security', 'Space systems, bio-cyber interfaces, and frontier security domains.', 'sparkles', 30, 'published')
ON CONFLICT (slug) DO NOTHING;

-- 9. Private helper triggers & security invariants (pinned empty search_path)

-- 9a. Timestamps & actor attribution
CREATE TRIGGER domains_set_updated_at
  BEFORE UPDATE ON public.domains
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER concepts_set_updated_at
  BEFORE UPDATE ON public.concepts
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE FUNCTION private.stamp_actor_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF TG_OP = 'INSERT' THEN
    IF v_uid IS NOT NULL THEN
      NEW.created_by := v_uid;
      NEW.updated_by := v_uid;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.created_by := OLD.created_by;
    IF v_uid IS NOT NULL THEN
      NEW.updated_by := v_uid;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.stamp_actor_columns() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER domains_stamp_actors
  BEFORE INSERT OR UPDATE ON public.domains
  FOR EACH ROW
  EXECUTE FUNCTION private.stamp_actor_columns();

CREATE TRIGGER concepts_stamp_actors
  BEFORE INSERT OR UPDATE ON public.concepts
  FOR EACH ROW
  EXECUTE FUNCTION private.stamp_actor_columns();

CREATE OR REPLACE FUNCTION private.stamp_created_by_only()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NOT NULL THEN
    NEW.created_by := v_uid;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.stamp_created_by_only() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER concept_domain_memberships_stamp_actor
  BEFORE INSERT ON public.concept_domain_memberships
  FOR EACH ROW
  EXECUTE FUNCTION private.stamp_created_by_only();

CREATE TRIGGER concept_aliases_stamp_actor
  BEFORE INSERT ON public.concept_aliases
  FOR EACH ROW
  EXECUTE FUNCTION private.stamp_created_by_only();

CREATE TRIGGER concept_relationships_stamp_actor
  BEFORE INSERT ON public.concept_relationships
  FOR EACH ROW
  EXECUTE FUNCTION private.stamp_created_by_only();

-- 9b. Keep concepts.primary_domain_id synchronized with concept_domain_memberships
CREATE OR REPLACE FUNCTION private.sync_concept_primary_domain()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM pg_catalog.set_config('app.syncing_primary_domain', '1', true);

  IF TG_OP = 'UPDATE' AND NEW.primary_domain_id IS DISTINCT FROM OLD.primary_domain_id THEN
    UPDATE public.concept_domain_memberships
       SET membership_type = 'secondary'
     WHERE concept_id = NEW.id
       AND membership_type = 'primary'
       AND domain_id <> NEW.primary_domain_id;
  END IF;

  INSERT INTO public.concept_domain_memberships (concept_id, domain_id, membership_type, created_by)
  VALUES (NEW.id, NEW.primary_domain_id, 'primary', COALESCE(NEW.updated_by, NEW.created_by))
  ON CONFLICT (concept_id, domain_id)
  DO UPDATE SET membership_type = 'primary';

  PERFORM pg_catalog.set_config('app.syncing_primary_domain', '0', true);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_concept_primary_domain() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER concepts_sync_primary_domain
  AFTER INSERT OR UPDATE OF primary_domain_id ON public.concepts
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_concept_primary_domain();

CREATE OR REPLACE FUNCTION private.protect_primary_domain_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF pg_catalog.current_setting('app.syncing_primary_domain', true) = '1' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' AND OLD.membership_type = 'primary' THEN
    RAISE EXCEPTION 'Cannot remove primary domain membership directly; update concepts.primary_domain_id instead.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'UPDATE' AND (OLD.membership_type = 'primary' OR NEW.membership_type = 'primary') THEN
    RAISE EXCEPTION 'Cannot reassign primary domain membership directly; update concepts.primary_domain_id instead.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION private.protect_primary_domain_membership() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER concept_domain_memberships_protect_primary
  BEFORE UPDATE OR DELETE ON public.concept_domain_memberships
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_primary_domain_membership();

-- 9c. Recursive hierarchy cycle prevention
CREATE OR REPLACE FUNCTION private.prevent_concept_hierarchy_cycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cycle_found BOOLEAN;
BEGIN
  IF NEW.parent_concept_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.parent_concept_id = NEW.id THEN
    RAISE EXCEPTION 'Hierarchy cycle detected: a concept cannot be its own parent.'
      USING ERRCODE = 'check_violation';
  END IF;

  WITH RECURSIVE ancestors AS (
    SELECT c.id, c.parent_concept_id
      FROM public.concepts AS c
     WHERE c.id = NEW.parent_concept_id
    UNION ALL
    SELECT p.id, p.parent_concept_id
      FROM public.concepts AS p
      INNER JOIN ancestors AS a ON p.id = a.parent_concept_id
  )
  SELECT EXISTS (
    SELECT 1 FROM ancestors WHERE id = NEW.id
  ) INTO v_cycle_found;

  IF v_cycle_found THEN
    RAISE EXCEPTION 'Hierarchy cycle detected: target parent is a descendant of this concept.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.prevent_concept_hierarchy_cycle() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER concepts_prevent_hierarchy_cycle
  BEFORE INSERT OR UPDATE OF parent_concept_id ON public.concepts
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_concept_hierarchy_cycle();

-- 9d. Typed relationship cycle prevention (prerequisite and depends_on graphs must be acyclic)
CREATE OR REPLACE FUNCTION private.prevent_relationship_cycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cycle_found BOOLEAN;
BEGIN
  IF NEW.source_concept_id = NEW.target_concept_id THEN
    RAISE EXCEPTION 'Self-referencing concept relationships are not permitted.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.relationship_type NOT IN ('prerequisite', 'depends_on') THEN
    RETURN NEW;
  END IF;

  WITH RECURSIVE reachable AS (
    SELECT NEW.target_concept_id AS concept_id
    UNION
    SELECT cr.target_concept_id
      FROM public.concept_relationships AS cr
      INNER JOIN reachable AS r ON cr.source_concept_id = r.concept_id
     WHERE cr.relationship_type = NEW.relationship_type
       AND (TG_OP <> 'UPDATE' OR cr.id <> NEW.id)
  )
  SELECT EXISTS (
    SELECT 1 FROM reachable WHERE concept_id = NEW.source_concept_id
  ) INTO v_cycle_found;

  IF v_cycle_found THEN
    RAISE EXCEPTION 'Cycle detected in % relationship graph.', NEW.relationship_type
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.prevent_relationship_cycle() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER concept_relationships_prevent_cycle
  BEFORE INSERT OR UPDATE OF source_concept_id, target_concept_id, relationship_type ON public.concept_relationships
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_relationship_cycle();

-- 9e. Revision immutability & workflow state machine enforcement
CREATE OR REPLACE FUNCTION private.enforce_revision_governance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_content_changed BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Concept revisions are immutable and cannot be deleted.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_uid := auth.uid();

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN
      RAISE EXCEPTION 'New revisions must be created in draft status.'
        USING ERRCODE = 'check_violation';
    END IF;
    IF v_uid IS NOT NULL THEN
      NEW.author_id := v_uid;
    END IF;
    NEW.submitted_by := NULL;
    NEW.submitted_at := NULL;
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.published_by := NULL;
    NEW.published_at := NULL;
    RETURN NEW;
  END IF;

  -- TG_OP = 'UPDATE': protect immutable identity & provenance fields
  IF NEW.id <> OLD.id
     OR NEW.concept_id <> OLD.concept_id
     OR NEW.revision_number <> OLD.revision_number
     OR NEW.based_on_revision_id IS DISTINCT FROM OLD.based_on_revision_id
     OR NEW.author_id IS DISTINCT FROM OLD.author_id
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Revision identity and provenance metadata are immutable.'
      USING ERRCODE = 'check_violation';
  END IF;

  v_content_changed :=
    NEW.title IS DISTINCT FROM OLD.title
    OR NEW.summary IS DISTINCT FROM OLD.summary
    OR NEW.body_markdown IS DISTINCT FROM OLD.body_markdown
    OR NEW.sections IS DISTINCT FROM OLD.sections
    OR NEW.learning_objectives IS DISTINCT FROM OLD.learning_objectives
    OR NEW.examples IS DISTINCT FROM OLD.examples
    OR NEW.difficulty IS DISTINCT FROM OLD.difficulty
    OR NEW.estimated_minutes IS DISTINCT FROM OLD.estimated_minutes
    OR NEW.change_summary IS DISTINCT FROM OLD.change_summary;

  IF v_content_changed AND OLD.status NOT IN ('draft', 'needs_updating', 'rejected') THEN
    RAISE EXCEPTION 'Published, under-review, verified, or archived revisions are immutable; create a new revision instead.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_content_changed AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Cannot edit revision content and transition governance state in the same direct update.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'draft' AND NEW.status NOT IN ('under_review', 'archived') THEN
      RAISE EXCEPTION 'Invalid workflow transition from draft to %.', NEW.status USING ERRCODE = 'check_violation';
    ELSIF OLD.status = 'under_review' AND NEW.status NOT IN ('verified', 'rejected', 'draft', 'archived') THEN
      RAISE EXCEPTION 'Invalid workflow transition from under_review to %.', NEW.status USING ERRCODE = 'check_violation';
    ELSIF OLD.status = 'verified' AND NEW.status NOT IN ('published', 'rejected', 'needs_updating', 'archived') THEN
      RAISE EXCEPTION 'Invalid workflow transition from verified to %.', NEW.status USING ERRCODE = 'check_violation';
    ELSIF OLD.status = 'published' AND NEW.status NOT IN ('needs_updating', 'archived') THEN
      RAISE EXCEPTION 'Invalid workflow transition from published to %.', NEW.status USING ERRCODE = 'check_violation';
    ELSIF OLD.status = 'needs_updating' AND NEW.status NOT IN ('under_review', 'archived') THEN
      RAISE EXCEPTION 'Invalid workflow transition from needs_updating to %.', NEW.status USING ERRCODE = 'check_violation';
    ELSIF OLD.status = 'rejected' AND NEW.status NOT IN ('draft', 'under_review', 'archived') THEN
      RAISE EXCEPTION 'Invalid workflow transition from rejected to %.', NEW.status USING ERRCODE = 'check_violation';
    ELSIF OLD.status = 'archived' THEN
      RAISE EXCEPTION 'Archived revisions cannot transition; use rollback to create a new draft revision.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.status = 'published' AND pg_catalog.current_setting('app.publishing_revision', true) IS DISTINCT FROM '1' THEN
      RAISE EXCEPTION 'Revisions must be published through publish_concept_revision().'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NEW.status = 'archived'
       AND OLD.status = 'published'
       AND pg_catalog.current_setting('app.publishing_revision', true) IS DISTINCT FROM '1'
       AND EXISTS (
         SELECT 1
           FROM public.concepts AS c
          WHERE c.id = OLD.concept_id
            AND c.published_revision_id = OLD.id
            AND c.status = 'published'
       ) THEN
      RAISE EXCEPTION 'Cannot archive the currently published revision while the concept remains published.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_revision_governance() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER concept_revisions_enforce_governance
  BEFORE INSERT OR UPDATE OR DELETE ON public.concept_revisions
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_revision_governance();

CREATE OR REPLACE FUNCTION private.protect_revision_workflow_events()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Revision workflow events are append-only and cannot be modified or deleted.'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

REVOKE ALL ON FUNCTION private.protect_revision_workflow_events() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER revision_workflow_events_immutable
  BEFORE UPDATE OR DELETE ON public.revision_workflow_events
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_revision_workflow_events();

-- 9f. Audit triggers (non-secret metadata only)
CREATE OR REPLACE FUNCTION private.audit_knowledge_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID;
  v_action TEXT;
  v_entity_id UUID;
  v_meta JSONB;
BEGIN
  IF pg_catalog.current_setting('app.skip_knowledge_audit', true) = '1' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_actor := auth.uid();

  IF TG_TABLE_NAME = 'domains' THEN
    v_entity_id := COALESCE(NEW.id, OLD.id);
    v_action := CASE WHEN TG_OP = 'INSERT' THEN 'domain.created' ELSE 'domain.updated' END;
    v_meta := pg_catalog.jsonb_build_object(
      'slug', COALESCE(NEW.slug, OLD.slug),
      'status', COALESCE(NEW.status, OLD.status)
    );
    INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, 'domain', v_entity_id, v_meta);
  ELSIF TG_TABLE_NAME = 'concepts' THEN
    v_entity_id := COALESCE(NEW.id, OLD.id);
    v_action := CASE
      WHEN TG_OP = 'INSERT' THEN 'concept.created'
      WHEN NEW.status = 'archived' AND OLD.status <> 'archived' THEN 'concept.archived'
      ELSE 'concept.updated'
    END;
    v_meta := pg_catalog.jsonb_build_object(
      'slug', COALESCE(NEW.slug, OLD.slug),
      'status', COALESCE(NEW.status, OLD.status),
      'parent_concept_id', COALESCE(NEW.parent_concept_id, OLD.parent_concept_id)
    );
    INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, 'concept', v_entity_id, v_meta);
  ELSIF TG_TABLE_NAME = 'concept_domain_memberships' THEN
    IF pg_catalog.current_setting('app.syncing_primary_domain', true) = '1' THEN
      RETURN COALESCE(NEW, OLD);
    END IF;
    v_entity_id := COALESCE(NEW.concept_id, OLD.concept_id);
    v_action := CASE
      WHEN TG_OP = 'INSERT' THEN 'concept_domain.added'
      WHEN TG_OP = 'DELETE' THEN 'concept_domain.removed'
      ELSE 'concept_domain.updated'
    END;
    v_meta := pg_catalog.jsonb_build_object(
      'domain_id', COALESCE(NEW.domain_id, OLD.domain_id),
      'membership_type', COALESCE(NEW.membership_type, OLD.membership_type)
    );
    INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, 'concept_domain_membership', v_entity_id, v_meta);
  ELSIF TG_TABLE_NAME = 'concept_aliases' THEN
    v_entity_id := COALESCE(NEW.concept_id, OLD.concept_id);
    v_action := CASE
      WHEN TG_OP = 'INSERT' THEN 'concept_alias.added'
      WHEN TG_OP = 'DELETE' THEN 'concept_alias.removed'
      ELSE 'concept_alias.updated'
    END;
    v_meta := pg_catalog.jsonb_build_object(
      'alias_id', COALESCE(NEW.id, OLD.id),
      'alias_type', COALESCE(NEW.alias_type, OLD.alias_type)
    );
    INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, 'concept_alias', v_entity_id, v_meta);
  ELSIF TG_TABLE_NAME = 'concept_relationships' THEN
    v_entity_id := COALESCE(NEW.id, OLD.id);
    v_action := CASE
      WHEN TG_OP = 'INSERT' THEN 'concept_relationship.added'
      WHEN TG_OP = 'DELETE' THEN 'concept_relationship.removed'
      ELSE 'concept_relationship.updated'
    END;
    v_meta := pg_catalog.jsonb_build_object(
      'source_concept_id', COALESCE(NEW.source_concept_id, OLD.source_concept_id),
      'target_concept_id', COALESCE(NEW.target_concept_id, OLD.target_concept_id),
      'relationship_type', COALESCE(NEW.relationship_type, OLD.relationship_type)
    );
    INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, 'concept_relationship', v_entity_id, v_meta);
  ELSIF TG_TABLE_NAME = 'concept_revisions' THEN
    v_entity_id := COALESCE(NEW.id, OLD.id);
    IF TG_OP = 'INSERT' THEN
      v_action := 'revision.created';
    ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
      v_action := 'revision.' || NEW.status;
    ELSE
      v_action := 'revision.updated';
    END IF;
    v_meta := pg_catalog.jsonb_build_object(
      'concept_id', COALESCE(NEW.concept_id, OLD.concept_id),
      'revision_number', COALESCE(NEW.revision_number, OLD.revision_number),
      'status', COALESCE(NEW.status, OLD.status)
    );
    INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, 'concept_revision', v_entity_id, v_meta);
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION private.audit_knowledge_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER domains_audit_changes
  AFTER INSERT OR UPDATE ON public.domains
  FOR EACH ROW
  EXECUTE FUNCTION private.audit_knowledge_changes();

CREATE TRIGGER concepts_audit_changes
  AFTER INSERT OR UPDATE ON public.concepts
  FOR EACH ROW
  EXECUTE FUNCTION private.audit_knowledge_changes();

CREATE TRIGGER concept_domain_memberships_audit_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.concept_domain_memberships
  FOR EACH ROW
  EXECUTE FUNCTION private.audit_knowledge_changes();

CREATE TRIGGER concept_aliases_audit_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.concept_aliases
  FOR EACH ROW
  EXECUTE FUNCTION private.audit_knowledge_changes();

CREATE TRIGGER concept_relationships_audit_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.concept_relationships
  FOR EACH ROW
  EXECUTE FUNCTION private.audit_knowledge_changes();

CREATE TRIGGER concept_revisions_audit_changes
  AFTER INSERT OR UPDATE ON public.concept_revisions
  FOR EACH ROW
  EXECUTE FUNCTION private.audit_knowledge_changes();

-- 10. Controlled governance RPCs & recursive query functions

CREATE OR REPLACE FUNCTION public.create_concept_revision(
  p_concept_id UUID,
  p_title TEXT,
  p_summary TEXT DEFAULT '',
  p_body_markdown TEXT DEFAULT '',
  p_sections JSONB DEFAULT '[]'::jsonb,
  p_learning_objectives JSONB DEFAULT '[]'::jsonb,
  p_examples JSONB DEFAULT '[]'::jsonb,
  p_difficulty TEXT DEFAULT NULL,
  p_estimated_minutes INTEGER DEFAULT NULL,
  p_change_summary TEXT DEFAULT '',
  p_based_on_revision_id UUID DEFAULT NULL
)
RETURNS public.concept_revisions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_next_rev INTEGER;
  v_created public.concept_revisions;
BEGIN
  IF NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Administrator role required to create concept revisions.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_uid := auth.uid();

  PERFORM 1 FROM public.concepts WHERE id = p_concept_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target concept not found.' USING ERRCODE = 'foreign_key_violation';
  END IF;

  SELECT COALESCE(MAX(revision_number), 0) + 1
    INTO v_next_rev
    FROM public.concept_revisions
   WHERE concept_id = p_concept_id;

  INSERT INTO public.concept_revisions (
    concept_id,
    revision_number,
    based_on_revision_id,
    title,
    summary,
    body_markdown,
    sections,
    learning_objectives,
    examples,
    difficulty,
    estimated_minutes,
    change_summary,
    status,
    author_id
  )
  VALUES (
    p_concept_id,
    v_next_rev,
    p_based_on_revision_id,
    p_title,
    COALESCE(p_summary, ''),
    COALESCE(p_body_markdown, ''),
    COALESCE(p_sections, '[]'::jsonb),
    COALESCE(p_learning_objectives, '[]'::jsonb),
    COALESCE(p_examples, '[]'::jsonb),
    p_difficulty,
    p_estimated_minutes,
    COALESCE(p_change_summary, ''),
    'draft',
    v_uid
  )
  RETURNING * INTO v_created;

  INSERT INTO public.revision_workflow_events (
    revision_id,
    concept_id,
    actor_id,
    from_status,
    to_status,
    event_type,
    comment
  )
  VALUES (
    v_created.id,
    v_created.concept_id,
    v_uid,
    NULL,
    'draft',
    'draft_created',
    COALESCE(p_change_summary, '')
  );

  RETURN v_created;
END;
$$;

REVOKE ALL ON FUNCTION public.create_concept_revision(UUID, TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, INTEGER, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_concept_revision(UUID, TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, INTEGER, TEXT, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.transition_revision_status(
  p_revision_id UUID,
  p_target_status TEXT,
  p_comment TEXT DEFAULT ''
)
RETURNS public.concept_revisions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_existing public.concept_revisions;
  v_updated public.concept_revisions;
  v_event_type TEXT;
BEGIN
  IF NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Administrator role required to change revision workflow status.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_target_status = 'published' THEN
    RAISE EXCEPTION 'Use publish_concept_revision() to publish a verified revision.'
      USING ERRCODE = 'check_violation';
  END IF;

  v_uid := auth.uid();

  SELECT * INTO v_existing
    FROM public.concept_revisions
   WHERE id = p_revision_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Revision not found.' USING ERRCODE = 'no_data_found';
  END IF;

  v_event_type := CASE p_target_status
    WHEN 'under_review' THEN 'submitted_for_review'
    WHEN 'verified' THEN 'verified'
    WHEN 'rejected' THEN 'rejected'
    WHEN 'needs_updating' THEN 'needs_updating_flagged'
    WHEN 'archived' THEN 'archived'
    WHEN 'draft' THEN 'reopened_to_draft'
    ELSE NULL
  END;

  IF v_event_type IS NULL THEN
    RAISE EXCEPTION 'Unsupported target status: %', p_target_status USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.concept_revisions
     SET status = p_target_status,
         submitted_by = CASE WHEN p_target_status = 'under_review' THEN v_uid ELSE submitted_by END,
         submitted_at = CASE WHEN p_target_status = 'under_review' THEN pg_catalog.now() ELSE submitted_at END,
         reviewed_by = CASE WHEN p_target_status IN ('verified', 'rejected') THEN v_uid ELSE reviewed_by END,
         reviewed_at = CASE WHEN p_target_status IN ('verified', 'rejected') THEN pg_catalog.now() ELSE reviewed_at END,
         review_notes = CASE
           WHEN p_target_status IN ('verified', 'rejected', 'needs_updating') THEN COALESCE(p_comment, '')
           ELSE review_notes
         END
   WHERE id = p_revision_id
   RETURNING * INTO v_updated;

  INSERT INTO public.revision_workflow_events (
    revision_id,
    concept_id,
    actor_id,
    from_status,
    to_status,
    event_type,
    comment
  )
  VALUES (
    v_updated.id,
    v_updated.concept_id,
    v_uid,
    v_existing.status,
    v_updated.status,
    v_event_type,
    COALESCE(p_comment, '')
  );

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_revision_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_revision_status(UUID, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.publish_concept_revision(
  p_revision_id UUID,
  p_comment TEXT DEFAULT ''
)
RETURNS public.concept_revisions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_rev public.concept_revisions;
  v_concept public.concepts;
  v_published public.concept_revisions;
BEGIN
  IF NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Administrator role required to publish revisions.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_uid := auth.uid();

  SELECT * INTO v_rev
    FROM public.concept_revisions
   WHERE id = p_revision_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Revision not found.' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_rev.status <> 'verified' THEN
    RAISE EXCEPTION 'Only verified revisions can be published (current status: %).', v_rev.status
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_concept
    FROM public.concepts
   WHERE id = v_rev.concept_id
   FOR UPDATE;

  PERFORM pg_catalog.set_config('app.publishing_revision', '1', true);

  IF v_concept.published_revision_id IS NOT NULL AND v_concept.published_revision_id <> v_rev.id THEN
    UPDATE public.concept_revisions
       SET status = 'archived'
     WHERE id = v_concept.published_revision_id
       AND status = 'published';

    INSERT INTO public.revision_workflow_events (
      revision_id,
      concept_id,
      actor_id,
      from_status,
      to_status,
      event_type,
      comment
    )
    VALUES (
      v_concept.published_revision_id,
      v_concept.id,
      v_uid,
      'published',
      'archived',
      'archived',
      'Superseded by newly published revision #' || v_rev.revision_number
    );
  END IF;

  UPDATE public.concept_revisions
     SET status = 'published',
         published_by = v_uid,
         published_at = pg_catalog.now()
   WHERE id = v_rev.id
   RETURNING * INTO v_published;

  UPDATE public.concepts
     SET published_revision_id = v_published.id,
         status = 'published',
         difficulty = COALESCE(v_published.difficulty, difficulty),
         estimated_minutes = COALESCE(v_published.estimated_minutes, estimated_minutes),
         updated_by = v_uid
   WHERE id = v_concept.id;

  PERFORM pg_catalog.set_config('app.publishing_revision', '0', true);

  INSERT INTO public.revision_workflow_events (
    revision_id,
    concept_id,
    actor_id,
    from_status,
    to_status,
    event_type,
    comment
  )
  VALUES (
    v_published.id,
    v_published.concept_id,
    v_uid,
    'verified',
    'published',
    'published',
    COALESCE(p_comment, '')
  );

  RETURN v_published;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_concept_revision(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_concept_revision(UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.rollback_concept_revision(
  p_source_revision_id UUID,
  p_change_summary TEXT DEFAULT ''
)
RETURNS public.concept_revisions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_source public.concept_revisions;
  v_next_rev INTEGER;
  v_created public.concept_revisions;
  v_summary TEXT;
BEGIN
  IF NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Administrator role required to rollback revisions.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_uid := auth.uid();

  SELECT * INTO v_source
    FROM public.concept_revisions
   WHERE id = p_source_revision_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source revision not found.' USING ERRCODE = 'no_data_found';
  END IF;

  PERFORM 1 FROM public.concepts WHERE id = v_source.concept_id FOR UPDATE;

  SELECT COALESCE(MAX(revision_number), 0) + 1
    INTO v_next_rev
    FROM public.concept_revisions
   WHERE concept_id = v_source.concept_id;

  v_summary := COALESCE(
    NULLIF(pg_catalog.btrim(p_change_summary), ''),
    'Rollback draft created from revision #' || v_source.revision_number
  );

  PERFORM pg_catalog.set_config('app.skip_knowledge_audit', '1', true);

  INSERT INTO public.concept_revisions (
    concept_id,
    revision_number,
    based_on_revision_id,
    title,
    summary,
    body_markdown,
    sections,
    learning_objectives,
    examples,
    difficulty,
    estimated_minutes,
    change_summary,
    status,
    author_id
  )
  VALUES (
    v_source.concept_id,
    v_next_rev,
    v_source.id,
    v_source.title,
    v_source.summary,
    v_source.body_markdown,
    v_source.sections,
    v_source.learning_objectives,
    v_source.examples,
    v_source.difficulty,
    v_source.estimated_minutes,
    v_summary,
    'draft',
    v_uid
  )
  RETURNING * INTO v_created;

  PERFORM pg_catalog.set_config('app.skip_knowledge_audit', '0', true);

  INSERT INTO public.revision_workflow_events (
    revision_id,
    concept_id,
    actor_id,
    from_status,
    to_status,
    event_type,
    comment
  )
  VALUES (
    v_created.id,
    v_created.concept_id,
    v_uid,
    NULL,
    'draft',
    'rollback_created',
    v_summary
  );

  INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid,
    'revision.rollback_created',
    'concept_revision',
    v_created.id,
    pg_catalog.jsonb_build_object(
      'concept_id', v_created.concept_id,
      'revision_number', v_created.revision_number,
      'source_revision_id', v_source.id,
      'source_revision_number', v_source.revision_number
    )
  );

  RETURN v_created;
END;
$$;

REVOKE ALL ON FUNCTION public.rollback_concept_revision(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rollback_concept_revision(UUID, TEXT) TO authenticated;

-- 10b. Security-invoker recursive traversal & alias resolution helpers (respects caller RLS)
CREATE OR REPLACE FUNCTION public.get_concept_ancestors(p_concept_id UUID)
RETURNS TABLE (
  id UUID,
  slug TEXT,
  name TEXT,
  parent_concept_id UUID,
  status TEXT,
  depth INTEGER
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH RECURSIVE chain AS (
    SELECT c.id, c.slug, c.name, c.parent_concept_id, c.status, 0 AS depth
      FROM public.concepts AS c
     WHERE c.id = p_concept_id
    UNION ALL
    SELECT p.id, p.slug, p.name, p.parent_concept_id, p.status, ch.depth + 1 AS depth
      FROM public.concepts AS p
      INNER JOIN chain AS ch ON p.id = ch.parent_concept_id
  )
  SELECT id, slug, name, parent_concept_id, status, depth
    FROM chain
   ORDER BY depth DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_concept_ancestors(UUID) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.resolve_concept_by_alias(p_alias TEXT)
RETURNS TABLE (
  concept_id UUID,
  slug TEXT,
  name TEXT,
  alias TEXT,
  alias_type TEXT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT c.id AS concept_id, c.slug, c.name, a.alias, a.alias_type
    FROM public.concept_aliases AS a
    INNER JOIN public.concepts AS c ON c.id = a.concept_id
   WHERE a.normalized_alias = lower(btrim(p_alias))
   ORDER BY c.name ASC;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_concept_by_alias(TEXT) TO anon, authenticated;

-- 11. Least-privilege grants & Row-Level Security policies

-- 11a. domains
ALTER TABLE public.domains ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.domains FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.domains TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.domains TO authenticated;
GRANT ALL ON TABLE public.domains TO service_role;

CREATE POLICY domains_select_public
  ON public.domains
  FOR SELECT
  TO anon, authenticated
  USING (status = 'published');

CREATE POLICY domains_select_admin
  ON public.domains
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

CREATE POLICY domains_insert_admin
  ON public.domains
  FOR INSERT
  TO authenticated
  WITH CHECK (private.current_user_has_role('administrator'));

CREATE POLICY domains_update_admin
  ON public.domains
  FOR UPDATE
  TO authenticated
  USING (private.current_user_has_role('administrator'))
  WITH CHECK (private.current_user_has_role('administrator'));

-- 11b. concepts
ALTER TABLE public.concepts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.concepts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.concepts TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.concepts TO authenticated;
GRANT ALL ON TABLE public.concepts TO service_role;

CREATE POLICY concepts_select_published
  ON public.concepts
  FOR SELECT
  TO anon, authenticated
  USING (status = 'published' AND published_revision_id IS NOT NULL);

CREATE POLICY concepts_select_admin
  ON public.concepts
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

CREATE POLICY concepts_insert_admin
  ON public.concepts
  FOR INSERT
  TO authenticated
  WITH CHECK (private.current_user_has_role('administrator'));

CREATE POLICY concepts_update_admin
  ON public.concepts
  FOR UPDATE
  TO authenticated
  USING (private.current_user_has_role('administrator'))
  WITH CHECK (private.current_user_has_role('administrator'));

-- 11c. concept_domain_memberships
ALTER TABLE public.concept_domain_memberships ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.concept_domain_memberships FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.concept_domain_memberships TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.concept_domain_memberships TO authenticated;
GRANT ALL ON TABLE public.concept_domain_memberships TO service_role;

CREATE POLICY concept_domain_memberships_select_published
  ON public.concept_domain_memberships
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.concepts AS c
       WHERE c.id = concept_id
         AND c.status = 'published'
         AND c.published_revision_id IS NOT NULL
    )
    AND EXISTS (
      SELECT 1 FROM public.domains AS d
       WHERE d.id = domain_id
         AND d.status = 'published'
    )
  );

CREATE POLICY concept_domain_memberships_select_admin
  ON public.concept_domain_memberships
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

CREATE POLICY concept_domain_memberships_write_admin
  ON public.concept_domain_memberships
  FOR ALL
  TO authenticated
  USING (private.current_user_has_role('administrator'))
  WITH CHECK (private.current_user_has_role('administrator'));

-- 11d. concept_aliases
ALTER TABLE public.concept_aliases ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.concept_aliases FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.concept_aliases TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.concept_aliases TO authenticated;
GRANT ALL ON TABLE public.concept_aliases TO service_role;

CREATE POLICY concept_aliases_select_published
  ON public.concept_aliases
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.concepts AS c
       WHERE c.id = concept_id
         AND c.status = 'published'
         AND c.published_revision_id IS NOT NULL
    )
  );

CREATE POLICY concept_aliases_select_admin
  ON public.concept_aliases
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

CREATE POLICY concept_aliases_write_admin
  ON public.concept_aliases
  FOR ALL
  TO authenticated
  USING (private.current_user_has_role('administrator'))
  WITH CHECK (private.current_user_has_role('administrator'));

-- 11e. concept_relationships
ALTER TABLE public.concept_relationships ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.concept_relationships FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.concept_relationships TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.concept_relationships TO authenticated;
GRANT ALL ON TABLE public.concept_relationships TO service_role;

CREATE POLICY concept_relationships_select_published
  ON public.concept_relationships
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.concepts AS sc
       WHERE sc.id = source_concept_id
         AND sc.status = 'published'
         AND sc.published_revision_id IS NOT NULL
    )
    AND EXISTS (
      SELECT 1 FROM public.concepts AS tc
       WHERE tc.id = target_concept_id
         AND tc.status = 'published'
         AND tc.published_revision_id IS NOT NULL
    )
  );

CREATE POLICY concept_relationships_select_admin
  ON public.concept_relationships
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

CREATE POLICY concept_relationships_write_admin
  ON public.concept_relationships
  FOR ALL
  TO authenticated
  USING (private.current_user_has_role('administrator'))
  WITH CHECK (private.current_user_has_role('administrator'));

-- 11f. concept_revisions
ALTER TABLE public.concept_revisions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.concept_revisions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.concept_revisions TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.concept_revisions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.concept_revisions TO service_role;

CREATE POLICY concept_revisions_select_published
  ON public.concept_revisions
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1 FROM public.concepts AS c
       WHERE c.id = concept_id
         AND c.status = 'published'
         AND c.published_revision_id = concept_revisions.id
    )
  );

CREATE POLICY concept_revisions_select_admin
  ON public.concept_revisions
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

CREATE POLICY concept_revisions_insert_admin
  ON public.concept_revisions
  FOR INSERT
  TO authenticated
  WITH CHECK (private.current_user_has_role('administrator'));

CREATE POLICY concept_revisions_update_admin
  ON public.concept_revisions
  FOR UPDATE
  TO authenticated
  USING (private.current_user_has_role('administrator'))
  WITH CHECK (private.current_user_has_role('administrator'));

-- 11g. revision_workflow_events (append-only, admin read only)
ALTER TABLE public.revision_workflow_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.revision_workflow_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.revision_workflow_events TO authenticated;
GRANT SELECT, INSERT ON TABLE public.revision_workflow_events TO service_role;

CREATE POLICY revision_workflow_events_select_admin
  ON public.revision_workflow_events
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));
