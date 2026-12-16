// Database schema. Runs on every start; every statement is idempotent.
export const SCHEMA_SQL = `
create table if not exists categories (
  name        text primary key,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists videos (
  id           text primary key,
  kind         text not null check (kind in ('video','short')),
  source       text not null,
  external_id  text not null,
  url          text not null,
  title        text not null,
  channel      text not null default '',
  duration     text not null default '',
  category     text not null references categories(name) on update cascade,
  age          text not null check (age in ('3-5','6-8','9-12')),
  description  text not null default '',
  via          text,
  home_rows    text[] not null default '{}',
  status       text not null default 'published' check (status in ('published','draft')),
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (source, external_id)
);
create index if not exists videos_kind_status on videos (kind, status, sort_order);

-- v2: more platforms, and a stored thumbnail for platforms without a fixed thumbnail address
alter table videos add column if not exists thumbnail_url text;
alter table videos drop constraint if exists videos_source_check;
alter table videos add constraint videos_source_check check (source in ('youtube','instagram','tiktok','vimeo','dailymotion'));

-- which starter-content batches have been added (so deleted items are not re-added)
create table if not exists seed_batches (
  name        text primary key,
  applied_at  timestamptz not null default now()
);

create table if not exists admins (
  id             text primary key,
  email          text not null unique,
  name           text not null,
  password_hash  text not null,
  created_at     timestamptz not null default now()
);

create table if not exists admin_sessions (
  token_hash  text primary key,
  admin_id    text not null references admins(id) on delete cascade,
  expires_at  timestamptz not null
);

create table if not exists rate_limits (
  key           text primary key,
  failures      int not null default 0,
  window_start  timestamptz not null default now(),
  locked_until  timestamptz
);

create table if not exists audit_log (
  id          bigserial primary key,
  actor       text not null,
  action      text not null,
  target      text,
  details     jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
`
