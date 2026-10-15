do $$
begin
  if public.is_wake_checkin_late(
    '2026-10-15 10:04:59+09:00'::timestamptz,
    '2026-10-15'::date,
    '10:00'::time
  ) then
    raise exception '10:04:59 should be on time';
  end if;

  if public.is_wake_checkin_late(
    '2026-10-15 10:05:00+09:00'::timestamptz,
    '2026-10-15'::date,
    '10:00'::time
  ) then
    raise exception '10:05:00 should be on time';
  end if;

  if not public.is_wake_checkin_late(
    '2026-10-15 10:05:00.001+09:00'::timestamptz,
    '2026-10-15'::date,
    '10:00'::time
  ) then
    raise exception '10:05:00.001 should be late';
  end if;
end;
$$;
