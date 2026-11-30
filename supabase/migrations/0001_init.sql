-- ==============================================================================
-- 0001_init.sql — InnovativeyoU Core Schema, Extensions, Indexes & Triggers
-- ==============================================================================

-- Extensions
create extension if not exists pg_trgm;
create extension if not exists unaccent;
create extension if not exists pgcrypto;

-- Helper: updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ------------------------------------------------------------------------------
-- 1. Profiles & Addresses
-- ------------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  phone text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  tier text not null default 'free' check (tier in ('free', 'premium')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  line1 text not null,
  line2 text,
  city text not null,
  state text not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  phone text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_addresses_user_id on public.addresses(user_id);

-- ------------------------------------------------------------------------------
-- 2. Catalogue: Categories, Products, Specs, Docs, Relations, Electrical, Kits
-- ------------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text,
  image_url text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_categories_slug on public.categories(slug);
create index if not exists idx_categories_parent on public.categories(parent_id);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  slug text not null unique,
  brand text not null default 'Generic',
  short_description text not null,
  description text not null,
  category_id uuid references public.categories(id) on delete set null,
  price_paise int not null check (price_paise >= 0),
  mrp_paise int not null check (mrp_paise >= 0),
  gst_rate numeric(5,2) not null default 18.00 check (gst_rate >= 0 and gst_rate <= 28),
  stock_qty int not null default 0 check (stock_qty >= 0),
  is_active boolean not null default true,
  tags text[] not null default '{}',
  applications text[] not null default '{}',
  search_vector tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_slug on public.products(slug);
create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_products_active on public.products(is_active);
create index if not exists idx_products_search_vector on public.products using gin(search_vector);
create index if not exists idx_products_name_trgm on public.products using gin(name gin_trgm_ops);
create index if not exists idx_products_tags on public.products using gin(tags);

-- Trigger to maintain weighted search_vector
create or replace function public.products_search_vector_update()
returns trigger
language plpgsql
as $$
begin
  new.search_vector :=
    setweight(to_tsvector('english', coalesce(unaccent(new.name), '')), 'A') ||
    setweight(to_tsvector('english', coalesce(unaccent(array_to_string(new.tags, ' ')), '')), 'B') ||
    setweight(to_tsvector('english', coalesce(unaccent(new.brand), '')), 'C') ||
    setweight(to_tsvector('english', coalesce(unaccent(new.short_description || ' ' || new.description), '')), 'D');
  return new;
end;
$$;

create trigger trg_products_search_vector
  before insert or update of name, tags, brand, short_description, description
  on public.products
  for each row execute function public.products_search_vector_update();

create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  url text not null,
  alt text not null default '',
  sort_order int not null default 0
);

create index if not exists idx_product_images_product on public.product_images(product_id);

create table if not exists public.product_specs (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  key text not null,
  value text not null,
  unit text,
  verification_status text not null default 'unverified' check (verification_status in ('verified', 'unverified')),
  source_url text
);

create index if not exists idx_product_specs_product on public.product_specs(product_id);

create table if not exists public.product_documents (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  type text not null check (type in ('datasheet', 'manual', 'guide')),
  title text not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_product_documents_product on public.product_documents(product_id);

create table if not exists public.product_relations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  related_product_id uuid not null references public.products(id) on delete cascade,
  relation text not null check (relation in ('alternative', 'accessory', 'compatible_with')),
  unique(product_id, related_product_id, relation)
);

create index if not exists idx_product_relations_product on public.product_relations(product_id);

create table if not exists public.product_electrical (
  product_id uuid primary key references public.products(id) on delete cascade,
  component_role text not null default 'other' check (
    component_role in ('mcu', 'sensor', 'motor', 'motor_driver', 'power_supply', 'battery', 'comm', 'actuator', 'passive', 'other')
  ),
  operating_voltage_min numeric(6,2),
  operating_voltage_max numeric(6,2),
  logic_level_v numeric(4,2),
  max_current_ma int,
  typical_current_ma int,
  stall_current_ma int,
  supply_max_current_ma int,
  interfaces text[] not null default '{}',
  pins_required int not null default 0,
  gpio_count int,
  i2c_addresses text[] not null default '{}',
  requires_flyback_diode boolean not null default false,
  notes text,
  verification_status text not null default 'unverified' check (verification_status in ('verified', 'unverified')),
  source_url text,
  updated_at timestamptz not null default now()
);

create trigger trg_product_electrical_updated_at
  before update on public.product_electrical
  for each row execute function public.set_updated_at();

create table if not exists public.kits (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null,
  difficulty text not null default '1/5',
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced')),
  discount_percent numeric(5,2) not null default 10.00,
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.kit_items (
  id uuid primary key default gen_random_uuid(),
  kit_id uuid not null references public.kits(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity int not null default 1 check (quantity > 0),
  is_optional boolean not null default false,
  is_swappable boolean not null default false,
  swap_group text
);

create index if not exists idx_kit_items_kit on public.kit_items(kit_id);

-- ------------------------------------------------------------------------------
-- 3. Commerce: Carts, Coupons, Orders, Wishlists, Reviews
-- ------------------------------------------------------------------------------
create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  updated_at timestamptz not null default now()
);

create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity int not null default 1 check (quantity > 0),
  unique(cart_id, product_id)
);

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('percent', 'flat_paise')),
  discount_value int not null check (discount_value > 0),
  min_order_paise int not null default 0,
  max_discount_paise int,
  is_active boolean not null default true,
  expires_at timestamptz,
  usage_limit int,
  used_count int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'pending' check (
    status in ('pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'refunded')
  ),
  subtotal_paise int not null check (subtotal_paise >= 0),
  discount_paise int not null default 0 check (discount_paise >= 0),
  gst_paise int not null default 0 check (gst_paise >= 0),
  shipping_paise int not null default 0 check (shipping_paise >= 0),
  total_paise int not null check (total_paise >= 0),
  coupon_code text,
  shipping_address jsonb not null,
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  payment_method text not null default 'razorpay' check (payment_method in ('razorpay', 'cod')),
  payment_status text not null default 'pending' check (
    payment_status in ('pending', 'paid', 'failed', 'refunded')
  ),
  tracking_number text,
  refund_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_user on public.orders(user_id);
create index if not exists idx_orders_created on public.orders(created_at desc);

create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name_snapshot text not null,
  sku_snapshot text not null,
  price_paise_snapshot int not null,
  gst_rate_snapshot numeric(5,2) not null default 18.00,
  quantity int not null check (quantity > 0)
);

create index if not exists idx_order_items_order on public.order_items(order_id);

create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id, product_id)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  title text,
  body text not null,
  is_verified_purchase boolean not null default false,
  is_approved boolean not null default true,
  created_at timestamptz not null default now(),
  unique(product_id, user_id)
);

create index if not exists idx_reviews_product on public.reviews(product_id);

-- ------------------------------------------------------------------------------
-- 4. Project Workspace
-- ------------------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text,
  category text,
  status text not null default 'idea' check (status in ('idea', 'planning', 'building', 'testing', 'done')),
  budget_paise int,
  checklist jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_user on public.projects(user_id);

create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

create table if not exists public.project_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity int not null default 1 check (quantity > 0),
  notes text,
  unique(project_id, product_id)
);

create table if not exists public.project_notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  type text not null check (type in ('note', 'wiring', 'code', 'troubleshooting', 'ai_summary')),
  title text not null,
  content text not null default '',
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_project_notes_project on public.project_notes(project_id);

create trigger trg_project_notes_updated_at
  before update on public.project_notes
  for each row execute function public.set_updated_at();

create table if not exists public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_project_files_project on public.project_files(project_id);

-- ------------------------------------------------------------------------------
-- 5. AI Assistant, Search & Operations
-- ------------------------------------------------------------------------------
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  title text not null default 'New Engineering Session',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_conversations_user on public.ai_conversations(user_id);

create trigger trg_ai_conversations_updated_at
  before update on public.ai_conversations
  for each row execute function public.set_updated_at();

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool')),
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_messages_conv on public.ai_messages(conversation_id, created_at);

create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  actor_key text not null,
  day date not null default current_date,
  request_count int not null default 0,
  token_estimate int not null default 0,
  unique(actor_key, day)
);

create table if not exists public.search_synonyms (
  id uuid primary key default gen_random_uuid(),
  term text not null unique,
  synonyms text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.search_logs (
  id uuid primary key default gen_random_uuid(),
  query text not null,
  normalized_query text not null,
  results_count int not null default 0,
  clicked_product_id uuid references public.products(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_search_logs_created on public.search_logs(created_at desc);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'replied', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.site_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  diff jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_log_created on public.audit_log(created_at desc);

create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count int not null default 1
);
