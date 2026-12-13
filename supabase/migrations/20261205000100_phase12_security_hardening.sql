-- ============================================================================
-- CyberNexus Phase 12 Security Hardening Migration
-- 1. Hardens private.is_safe_external_url against shorthand IPv4, mixed-radix
--    hex/octal octets, leading-zero IPv6 loopback expansions, multicast/NAT64/
--    6to4/documentation IPv6 ranges, backslashes, and metadata hostnames.
-- 2. Revokes default PUBLIC EXECUTE grants on get_concept_ancestors and
--    resolve_concept_by_alias and restricts execution to anon, authenticated,
--    and service_role consistently with all sibling RPCs.
-- ============================================================================

CREATE OR REPLACE FUNCTION private.is_safe_external_url(raw_url TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_trimmed TEXT;
  v_rest TEXT;
  v_authority TEXT;
  v_host TEXT;
  v_o1 INTEGER;
  v_o2 INTEGER;
  v_o3 INTEGER;
  v_o4 INTEGER;
  v_octets TEXT[];
  v_part TEXT;
  v_is_all_numeric_parts BOOLEAN;
BEGIN
  IF raw_url IS NULL THEN
    RETURN FALSE;
  END IF;

  v_trimmed := pg_catalog.btrim(raw_url);
  IF v_trimmed = '' OR pg_catalog.char_length(v_trimmed) > 2048 THEN
    RETURN FALSE;
  END IF;

  -- Reject ASCII control characters, whitespace, and authority backslash confusion
  IF v_trimmed ~ '[\x00-\x20\\]' THEN
    RETURN FALSE;
  END IF;

  IF v_trimmed !~* '^https?://' THEN
    RETURN FALSE;
  END IF;

  v_rest := pg_catalog.regexp_replace(v_trimmed, '^https?://', '', 'i');
  v_authority := pg_catalog.split_part(
    pg_catalog.split_part(
      pg_catalog.split_part(v_rest, '/', 1),
      '?',
      1
    ),
    '#',
    1
  );

  -- Prohibit empty authorities and embedded credentials
  IF v_authority = '' OR v_authority ~ '@' THEN
    RETURN FALSE;
  END IF;

  -- Bracketed IPv6 literal handling (reject zone IDs %, dotted IPv4-embedded forms, non-public ranges)
  IF v_authority LIKE '[%' THEN
    IF v_authority !~ '^\[[0-9a-fA-F:]+\](:\d+)?$' THEN
      RETURN FALSE;
    END IF;
    v_host := pg_catalog.lower(
      pg_catalog.regexp_replace(v_authority, '^\[([^\]]+)\](:\d+)?$', '\1')
    );

    -- Block ::, ::1, and arbitrary zero-padded loopback/unspecified forms (e.g. 0000::1, 0:0::1, ::0:1)
    IF v_host ~ '^(0+:)*::?(0+:)*0*[01]?$'
       OR v_host ~ '^(0{1,4}:){7}0{0,3}[01]$'
       OR v_host ~ '^(fc|fd|fe[89ab]|ff|2002:|2001:db8:|64:ff9b:|100::|::ffff:|(0+:)+ffff:)' THEN
      RETURN FALSE;
    END IF;

    IF v_authority ~ ':\d+$' THEN
      IF pg_catalog.regexp_replace(v_authority, '^.*:(\d+)$', '\1')::INTEGER NOT BETWEEN 1 AND 65535 THEN
        RETURN FALSE;
      END IF;
    END IF;

    RETURN TRUE;
  END IF;

  -- Port validation
  IF v_authority ~ ':\d+$' THEN
    IF pg_catalog.regexp_replace(v_authority, '^.*:(\d+)$', '\1')::INTEGER NOT BETWEEN 1 AND 65535 THEN
      RETURN FALSE;
    END IF;
  ELSIF v_authority ~ ':' THEN
    RETURN FALSE;
  END IF;

  v_host := pg_catalog.lower(pg_catalog.regexp_replace(v_authority, ':\d+$', ''));
  v_host := pg_catalog.regexp_replace(v_host, '\.+$', '');

  IF v_host = '' OR v_host !~ '\.' THEN
    RETURN FALSE;
  END IF;

  -- Block internal hostnames, local suffixes, and cloud metadata aliases
  IF v_host IN ('localhost', 'metadata.goog', 'metadata.google.internal', 'instance-data')
     OR v_host ~ '\.(localhost|local|internal|arpa|home|lan|corp|localdomain)$' THEN
    RETURN FALSE;
  END IF;

  -- Reject any single or multi-label numeric/hex/octal obfuscation (e.g. 127.1, 0x7f.0.0.1, 0177.0.0.1)
  v_octets := pg_catalog.string_to_array(v_host, '.');
  v_is_all_numeric_parts := TRUE;
  FOREACH v_part IN ARRAY v_octets LOOP
    IF v_part = '' THEN
      RETURN FALSE;
    END IF;
    IF NOT (v_part ~ '^\d+$' OR v_part ~* '^0x[0-9a-f]+$') THEN
      v_is_all_numeric_parts := FALSE;
      EXIT;
    END IF;
  END LOOP;

  IF v_is_all_numeric_parts THEN
    -- Must be strict canonical 4-octet decimal without leading zeros or hex prefixes
    IF pg_catalog.array_length(v_octets, 1) <> 4 THEN
      RETURN FALSE;
    END IF;

    FOREACH v_part IN ARRAY v_octets LOOP
      IF v_part !~ '^(0|[1-9]\d{0,2})$' THEN
        RETURN FALSE;
      END IF;
    END LOOP;

    v_o1 := v_octets[1]::INTEGER;
    v_o2 := v_octets[2]::INTEGER;
    v_o3 := v_octets[3]::INTEGER;
    v_o4 := v_octets[4]::INTEGER;

    IF v_o1 > 255 OR v_o2 > 255 OR v_o3 > 255 OR v_o4 > 255 THEN
      RETURN FALSE;
    END IF;

    -- Block 0/8, 10/8, 100.64/10 (CGNAT & Alibaba 100.100.100.200), 127/8, 169.254/16,
    -- 172.16/12, 192.0.0/24, 192.0.2/24, 192.168/16, 198.18/15, 198.51.100/24,
    -- 203.0.113/24, and >=224/4 multicast/reserved
    IF v_o1 IN (0, 10, 127)
       OR v_o1 >= 224
       OR (v_o1 = 100 AND v_o2 BETWEEN 64 AND 127)
       OR (v_o1 = 169 AND v_o2 = 254)
       OR (v_o1 = 172 AND v_o2 BETWEEN 16 AND 31)
       OR (v_o1 = 192 AND v_o2 = 0 AND v_o3 IN (0, 2))
       OR (v_o1 = 192 AND v_o2 = 168)
       OR (v_o1 = 198 AND v_o2 BETWEEN 18 AND 19)
       OR (v_o1 = 198 AND v_o2 = 51 AND v_o3 = 100)
       OR (v_o1 = 203 AND v_o2 = 0 AND v_o3 = 113) THEN
      RETURN FALSE;
    END IF;
  END IF;

  RETURN TRUE;
END;
$$;

-- Close default PUBLIC execute grants identified in Phase 12 ACL audit
REVOKE ALL ON FUNCTION public.get_concept_ancestors(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_concept_ancestors(UUID) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.resolve_concept_by_alias(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_concept_by_alias(TEXT) TO anon, authenticated, service_role;
