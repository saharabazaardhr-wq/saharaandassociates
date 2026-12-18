-- Closing the books (period lock), enforced by the database (2.9.0).
-- The app keeps the closing date in the company setup: sa_docs coll 'meta', id 'books', data.lockedUpto ('YYYY-MM-DD' or '').
-- For a login that is NOT an admin:
--   * no voucher (vch_*) dated on or before the closing date can be added, changed or deleted
--     (the check also looks at the voucher's older date and at an older copy of it in another financial-year collection)
--   * lockedUpto and lockLog in the company setup cannot be changed (only an admin closes or reopens the books)
-- Admins are not stopped here: the app makes an admin reopen the books first, and that reopening is logged in lockLog
-- (and every old version of the company setup is kept in sa_docs_history).
-- Calls with no login email (migrations, the sa-admin edge function, the SQL editor) are not limited.
-- Quotations and purchase orders live in collection 'pos' and are not locked.
create or replace function public.sa_period_lock() returns trigger
language plpgsql security definer set search_path = public as $f$
declare em text; r text; lk text; nd text; od text; xd text;
begin
  em := lower(coalesce(auth.jwt() ->> 'email', ''));
  if em = '' then return coalesce(new, old); end if;
  select role into r from public.sa_allowed where lower(email) = em limit 1;
  if r = 'admin' then return coalesce(new, old); end if;

  if tg_op <> 'DELETE' and new.coll = 'meta' then
    if tg_op = 'UPDATE' then
      if coalesce(old.data ->> 'lockedUpto', '') <> coalesce(new.data ->> 'lockedUpto', '')
         or coalesce(old.data -> 'lockLog', '[]'::jsonb) <> coalesce(new.data -> 'lockLog', '[]'::jsonb) then
        raise exception 'Only an admin can close or reopen the books.' using errcode = '42501';
      end if;
    elsif tg_op = 'INSERT' and not exists (select 1 from public.sa_docs d where d.coll = new.coll and d.id = new.id) then
      if coalesce(new.data ->> 'lockedUpto', '') <> '' then
        raise exception 'Only an admin can close or reopen the books.' using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  if (case when tg_op = 'DELETE' then old.coll else new.coll end) like 'vch\_%' then
    select coalesce(data ->> 'lockedUpto', '') into lk from public.sa_docs where coll = 'meta' and id = 'books';
    if coalesce(lk, '') = '' then return coalesce(new, old); end if;
    if tg_op = 'DELETE' then
      od := nullif(old.data ->> 'date', '');
      if od is not null and od <= lk then
        raise exception 'Books are closed up to %. This entry cannot be deleted.', lk using errcode = '42501';
      end if;
      return old;
    end if;
    nd := nullif(new.data ->> 'date', '');
    if tg_op = 'UPDATE' then od := nullif(old.data ->> 'date', ''); end if;
    select nullif(data ->> 'date', '') into xd from public.sa_docs where coll like 'vch\_%' and id = new.id and coll <> new.coll limit 1;
    if (nd is not null and nd <= lk) or (od is not null and od <= lk) or (xd is not null and xd <= lk) then
      raise exception 'Books are closed up to %. An entry dated up to then cannot be added or changed.', lk using errcode = '42501';
    end if;
  end if;
  return coalesce(new, old);
end $f$;

drop trigger if exists sa_period_lock_trg on public.sa_docs;
create trigger sa_period_lock_trg before insert or update or delete on public.sa_docs
  for each row execute function public.sa_period_lock();
