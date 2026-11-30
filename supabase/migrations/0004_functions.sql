-- ==============================================================================
-- 0004_functions.sql — Auth Profile Sync, Smart Search RPC, Atomic Stock, Rate Limit
-- ==============================================================================

-- 1. Automatically create profile on new auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    coalesce(new.raw_user_meta_data->>'avatar_url', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Smart Search RPC (weighted tsvector + pg_trgm similarity)
create or replace function public.search_products_smart(
  search_query text,
  category_slug text default null,
  in_stock_only boolean default false,
  min_price_paise int default null,
  max_price_paise int default null,
  result_limit int default 24
)
returns table (
  id uuid,
  sku text,
  name text,
  slug text,
  brand text,
  short_description text,
  price_paise int,
  mrp_paise int,
  gst_rate numeric,
  stock_qty int,
  tags text[],
  category_id uuid,
  rank real
)
language sql
stable
as $$
  with q as (
    select
      trim(unaccent(coalesce(search_query, ''))) as raw_q,
      websearch_to_tsquery('english', trim(unaccent(coalesce(search_query, '')))) as tsq
  )
  select
    p.id,
    p.sku,
    p.name,
    p.slug,
    p.brand,
    p.short_description,
    p.price_paise,
    p.mrp_paise,
    p.gst_rate,
    p.stock_qty,
    p.tags,
    p.category_id,
    (
      coalesce(ts_rank(p.search_vector, q.tsq), 0) * 2.0 +
      greatest(
        similarity(unaccent(lower(p.name)), lower(q.raw_q)),
        similarity(unaccent(lower(p.brand)), lower(q.raw_q))
      )
    )::real as rank
  from public.products p
  cross join q
  left join public.categories c on c.id = p.category_id
  where p.is_active = true
    and (category_slug is null or c.slug = category_slug)
    and (not in_stock_only or p.stock_qty > 0)
    and (min_price_paise is null or p.price_paise >= min_price_paise)
    and (max_price_paise is null or p.price_paise <= max_price_paise)
    and (
      q.raw_q = ''
      or p.search_vector @@ q.tsq
      or similarity(unaccent(lower(p.name)), lower(q.raw_q)) > 0.18
      or lower(p.name) like '%' || lower(q.raw_q) || '%'
      or exists (select 1 from unnest(p.tags) t where lower(t) like '%' || lower(q.raw_q) || '%')
    )
  order by rank desc, p.stock_qty desc, p.name asc
  limit result_limit;
$$;

-- 3. Atomic Stock Decrement for Paid Orders (prevents overselling)
create or replace function public.confirm_order_payment_and_decrement_stock(
  p_order_id uuid,
  p_razorpay_payment_id text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_item record;
  v_updated int;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    return false;
  end if;

  -- Idempotent: already paid
  if v_order.payment_status = 'paid' then
    return true;
  end if;

  -- Decrement stock atomically for each item
  for v_item in
    select product_id, quantity from public.order_items where order_id = p_order_id
  loop
    if v_item.product_id is not null then
      update public.products
      set stock_qty = stock_qty - v_item.quantity
      where id = v_item.product_id and stock_qty >= v_item.quantity;

      get diagnostics v_updated = row_count;
      if v_updated = 0 then
        raise exception 'Insufficient stock for product %', v_item.product_id;
      end if;
    end if;
  end loop;

  update public.orders
  set
    payment_status = 'paid',
    status = 'confirmed',
    razorpay_payment_id = p_razorpay_payment_id
  where id = p_order_id;

  return true;
end;
$$;

-- 4. Postgres Rate Limiter
create or replace function public.check_rate_limit(
  p_key text,
  p_limit int,
  p_window_seconds int
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_record record;
begin
  select * into v_record from public.rate_limits where key = p_key for update;

  if not found then
    insert into public.rate_limits(key, window_start, count)
    values (p_key, v_now, 1);
    return true;
  end if;

  if extract(epoch from (v_now - v_record.window_start)) >= p_window_seconds then
    update public.rate_limits
    set window_start = v_now, count = 1
    where key = p_key;
    return true;
  end if;

  if v_record.count >= p_limit then
    return false;
  end if;

  update public.rate_limits
  set count = count + 1
  where key = p_key;
  return true;
end;
$$;
