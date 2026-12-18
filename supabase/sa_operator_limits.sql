-- Data Entry Operator limits enforced by the database (2.9.0).
-- Before this, the operator limit was only on screen; the database let an operator write like an accountant.
-- Rules for a login whose sa_allowed.role is 'operator' (admin, accountant and viewer are not changed by this trigger;
-- viewers are already blocked by sa_can_write()):
--   * vouchers (vch_*) and purchase orders (pos): may add and edit, may NOT delete
--     (one exception: moving a voucher to another financial year copies it first, then removes the old copy)
--   * parties: may add a new party, may NOT edit or delete an existing one
--   * company setup (meta/books): may change only items, shards and accounts (accounts may only grow: a new expense ledger)
--   * any other collection: refused (add a rule here when a new collection is added to the app)
-- Calls with no login email (migrations, the sa-admin edge function, the SQL editor) are not limited.
create or replace function public.sa_operator_guard() returns trigger
language plpgsql security definer set search_path = public as $f$
declare r text;
begin
  select role into r from public.sa_allowed where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) limit 1;
  if r is distinct from 'operator' then return coalesce(new, old); end if;

  if tg_op = 'DELETE' then
    if old.coll like 'vch\_%' and exists (select 1 from public.sa_docs d where d.coll like 'vch\_%' and d.coll <> old.coll and d.id = old.id) then
      return old;
    end if;
    raise exception 'A Data Entry Operator cannot delete records.' using errcode = '42501';
  end if;

  -- an upsert fires the insert check first; if the row already exists the update check below decides
  if tg_op = 'INSERT' and exists (select 1 from public.sa_docs d where d.coll = new.coll and d.id = new.id) then
    return new;
  end if;

  if new.coll like 'vch\_%' or new.coll = 'pos' then
    return new;
  elsif new.coll = 'parties' then
    if tg_op = 'INSERT' then return new; end if;
    raise exception 'A Data Entry Operator cannot change an existing party.' using errcode = '42501';
  elsif new.coll = 'meta' then
    if tg_op = 'INSERT' then
      raise exception 'A Data Entry Operator cannot change the company setup.' using errcode = '42501';
    end if;
    if (old.data - 'items' - 'shards' - 'accounts' - 'lockedUpto' - 'lockLog') is distinct from (new.data - 'items' - 'shards' - 'accounts' - 'lockedUpto' - 'lockLog') then
      raise exception 'A Data Entry Operator cannot change the company setup.' using errcode = '42501';
    end if;
    if exists (
      select 1 from jsonb_array_elements(coalesce(old.data -> 'accounts', '[]'::jsonb)) a
      where not exists (select 1 from jsonb_array_elements(coalesce(new.data -> 'accounts', '[]'::jsonb)) b where b = a)
    ) then
      raise exception 'A Data Entry Operator cannot change or remove ledger accounts.' using errcode = '42501';
    end if;
    return new;
  end if;
  raise exception 'A Data Entry Operator cannot change this record.' using errcode = '42501';
end $f$;

drop trigger if exists sa_operator_guard_trg on public.sa_docs;
create trigger sa_operator_guard_trg before insert or update or delete on public.sa_docs
  for each row execute function public.sa_operator_guard();
