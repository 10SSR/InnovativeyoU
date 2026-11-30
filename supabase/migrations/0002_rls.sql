-- ==============================================================================
-- 0002_rls.sql — Row Level Security Policies for All Tables
-- ==============================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_specs enable row level security;
alter table public.product_documents enable row level security;
alter table public.product_relations enable row level security;
alter table public.product_electrical enable row level security;
alter table public.kits enable row level security;
alter table public.kit_items enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.wishlists enable row level security;
alter table public.reviews enable row level security;
alter table public.projects enable row level security;
alter table public.project_items enable row level security;
alter table public.project_notes enable row level security;
alter table public.project_files enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_usage enable row level security;
alter table public.search_synonyms enable row level security;
alter table public.search_logs enable row level security;
alter table public.contact_messages enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.site_config enable row level security;
alter table public.audit_log enable row level security;
alter table public.rate_limits enable row level security;

-- Profiles
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select role from public.profiles where id = auth.uid())
  );

create policy "profiles_admin_all" on public.profiles
  for all using (public.is_admin());

-- Addresses
create policy "addresses_owner_all" on public.addresses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Catalogue (Public read active, Admin full)
create policy "categories_public_read" on public.categories
  for select using (true);
create policy "categories_admin_write" on public.categories
  for all using (public.is_admin());

create policy "products_public_read" on public.products
  for select using (is_active = true or public.is_admin());
create policy "products_admin_write" on public.products
  for all using (public.is_admin());

create policy "product_images_public_read" on public.product_images
  for select using (true);
create policy "product_images_admin_write" on public.product_images
  for all using (public.is_admin());

create policy "product_specs_public_read" on public.product_specs
  for select using (true);
create policy "product_specs_admin_write" on public.product_specs
  for all using (public.is_admin());

create policy "product_documents_public_read" on public.product_documents
  for select using (true);
create policy "product_documents_admin_write" on public.product_documents
  for all using (public.is_admin());

create policy "product_relations_public_read" on public.product_relations
  for select using (true);
create policy "product_relations_admin_write" on public.product_relations
  for all using (public.is_admin());

create policy "product_electrical_public_read" on public.product_electrical
  for select using (true);
create policy "product_electrical_admin_write" on public.product_electrical
  for all using (public.is_admin());

create policy "kits_public_read" on public.kits
  for select using (is_active = true or public.is_admin());
create policy "kits_admin_write" on public.kits
  for all using (public.is_admin());

create policy "kit_items_public_read" on public.kit_items
  for select using (true);
create policy "kit_items_admin_write" on public.kit_items
  for all using (public.is_admin());

-- Carts
create policy "carts_owner_all" on public.carts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "cart_items_owner_all" on public.cart_items
  for all using (
    exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid())
  )
  with check (
    exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid())
  );

-- Coupons
create policy "coupons_public_read_active" on public.coupons
  for select using (is_active = true or public.is_admin());
create policy "coupons_admin_write" on public.coupons
  for all using (public.is_admin());

-- Orders (users read own; service role handles inserts/payment updates; admin reads/updates)
create policy "orders_select_own_or_admin" on public.orders
  for select using (auth.uid() = user_id or public.is_admin());
create policy "orders_admin_update" on public.orders
  for update using (public.is_admin());

create policy "order_items_select_own_or_admin" on public.order_items
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())
    )
  );

-- Wishlists
create policy "wishlists_owner_all" on public.wishlists
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Reviews
create policy "reviews_public_read" on public.reviews
  for select using (is_approved = true or auth.uid() = user_id or public.is_admin());
create policy "reviews_owner_insert" on public.reviews
  for insert with check (auth.uid() = user_id);
create policy "reviews_owner_update" on public.reviews
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "reviews_owner_delete" on public.reviews
  for delete using (auth.uid() = user_id or public.is_admin());
create policy "reviews_admin_all" on public.reviews
  for all using (public.is_admin());

-- Projects & Workspace
create policy "projects_owner_all" on public.projects
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "project_items_owner_all" on public.project_items
  for all using (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  )
  with check (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  );

create policy "project_notes_owner_all" on public.project_notes
  for all using (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  )
  with check (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  );

create policy "project_files_owner_all" on public.project_files
  for all using (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  )
  with check (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  );

-- AI Conversations
create policy "ai_conversations_owner_all" on public.ai_conversations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "ai_messages_owner_all" on public.ai_messages
  for all using (
    exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = auth.uid())
  )
  with check (
    exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = auth.uid())
  );

-- Search Synonyms & Logs
create policy "search_synonyms_public_read" on public.search_synonyms
  for select using (true);
create policy "search_synonyms_admin_write" on public.search_synonyms
  for all using (public.is_admin());

create policy "search_logs_insert_any" on public.search_logs
  for insert with check (true);
create policy "search_logs_admin_read" on public.search_logs
  for select using (public.is_admin());

-- Contact & Newsletter
create policy "contact_insert_any" on public.contact_messages
  for insert with check (true);
create policy "contact_admin_read_update" on public.contact_messages
  for all using (public.is_admin());

create policy "newsletter_insert_any" on public.newsletter_subscribers
  for insert with check (true);
create policy "newsletter_admin_read" on public.newsletter_subscribers
  for select using (public.is_admin());

-- Site Config & Audit Log
create policy "site_config_public_read" on public.site_config
  for select using (true);
create policy "site_config_admin_write" on public.site_config
  for all using (public.is_admin());

create policy "audit_log_admin_read" on public.audit_log
  for select using (public.is_admin());
