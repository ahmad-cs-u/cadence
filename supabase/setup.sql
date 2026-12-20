-- Run in the SQL Editor of the Cadence project. Safe to rerun to add marks.
-- Only the two RPCs are exposed through the default public Data API schema.
begin;
create schema if not exists cadence;
revoke all on schema cadence from public, anon;
grant usage on schema cadence to authenticated;

create table if not exists cadence.profiles (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name varchar(28) not null, semester varchar(36) not null,
  target int not null check (target between 1 and 99),
  allowance int not null check (allowance between 1 and 999999999),
  revision int not null default 1 check (revision>0)
);
create table if not exists cadence.courses (
  owner uuid default auth.uid() references cadence.profiles(owner) on delete cascade,
  id varchar(64), pos int not null, title varchar(80) not null,
  credits int not null check (credits between 1 and 12), lab boolean not null,
  quizzes int not null check (quizzes between 4 and 99),
  assignments int not null check (assignments between 4 and 99),
  held int not null check (held between 0 and 9999),
  attended int not null check (attended between 0 and held),
  points numeric check (points between 0 and 4),
  primary key(owner,id)
);
-- Existing courses keep their grade points and start without a what-if plan.
alter table cadence.courses add column if not exists marks jsonb;
create table if not exists cadence.tasks (
  owner uuid default auth.uid() references cadence.profiles(owner) on delete cascade,
  id varchar(64), pos int not null, title varchar(80) not null, course varchar(64),
  type text not null check (type in ('Task','Quiz','Assignment')),
  date date not null, done boolean not null,
  check (course is not null or type='Task'),
  primary key(owner,id), foreign key (owner,course) references cadence.courses(owner,id)
);
create table if not exists cadence.classes (
  owner uuid default auth.uid(), id varchar(64), pos int not null,
  course varchar(64) not null, slot int not null check (slot between 0 and 12),
  day int not null check (day between 0 and 6), start varchar(5) not null, room varchar(64) not null,
  unique(owner,course,slot), primary key(owner,id),
  foreign key (owner,course) references cadence.courses(owner,id) on delete cascade
);
create table if not exists cadence.exams (
  owner uuid default auth.uid(), id varchar(64), pos int not null,
  course varchar(64) not null, type text not null check (type in ('Midterm','Final','Lab exam','Other')),
  date date not null, start varchar(5) not null, minutes int not null check (minutes between 1 and 600),
  room varchar(64) not null, primary key(owner,id),
  foreign key (owner,course) references cadence.courses(owner,id) on delete cascade
);
create table if not exists cadence.expenses (
  owner uuid default auth.uid() references cadence.profiles(owner) on delete cascade,
  id varchar(64), pos int not null, title varchar(80) not null, category text not null
    check (category in ('Food','Transport','Study','Other')),
  amount int not null check (amount between 1 and 999999999), date date not null,
  primary key(owner,id)
);
create table if not exists cadence.sessions (
  owner uuid default auth.uid() references cadence.profiles(owner) on delete cascade,
  id varchar(64), pos int not null, minutes int not null check (minutes in (15,25,50)),
  date date not null, primary key(owner,id)
);

do $$
declare t text;
begin
  foreach t in array array['profiles','courses','tasks','classes','exams','expenses','sessions'] loop
    execute format('alter table cadence.%I enable row level security',t);
    execute format('revoke all on cadence.%I from public, anon',t);
    execute format('grant select, insert, update, delete on cadence.%I to authenticated',t);
    execute format('drop policy if exists own_records on cadence.%I',t);
    execute format('create policy own_records on cadence.%I for all to authenticated
      using (owner = (select auth.uid())) with check (owner = (select auth.uid()))',t);
  end loop;
end $$;

create or replace function public.cadence_load()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce((select jsonb_build_object('revision',p.revision,'marksEnabled',true,'data',
    (to_jsonb(p)-'owner'-'revision') || jsonb_build_object(
      'courses', coalesce((select jsonb_agg((case when r.marks is null then to_jsonb(r)-'marks' else to_jsonb(r) end)-'owner'-'pos' order by pos) from cadence.courses r where owner=p.owner),'[]'),
      'tasks', coalesce((select jsonb_agg((to_jsonb(r)-'owner'-'pos') || jsonb_build_object('course',coalesce(course,'')) order by pos) from cadence.tasks r where owner=p.owner),'[]'),
      'classes', coalesce((select jsonb_agg(to_jsonb(r)-'owner'-'pos' order by pos) from cadence.classes r where owner=p.owner),'[]'),
      'exams', coalesce((select jsonb_agg(to_jsonb(r)-'owner'-'pos' order by pos) from cadence.exams r where owner=p.owner),'[]'),
      'expenses', coalesce((select jsonb_agg(to_jsonb(r)-'owner'-'pos' order by pos) from cadence.expenses r where owner=p.owner),'[]'),
      'sessions', coalesce((select jsonb_agg(to_jsonb(r)-'owner'-'pos' order by pos) from cadence.sessions r where owner=p.owner),'[]')
    )) from cadence.profiles p where p.owner=auth.uid()),
    jsonb_build_object('revision',0,'data',null,'marksEnabled',true));
$$;

-- One transaction per save. Compare revisions before replacing this user's small dataset.
create or replace function public.cadence_save(payload jsonb, expected integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  next_revision integer;
begin
  if uid is null or expected is null or expected<0 or payload is null
    or octet_length(payload::text)>1500000 then raise exception 'Invalid workspace'; end if;
  if expected=0 then
    insert into cadence.profiles (owner,name,semester,target,allowance)
    values (uid,payload->>'name',payload->>'semester',(payload->>'target')::int,(payload->>'allowance')::int)
    on conflict (owner) do nothing returning revision into next_revision;
  else
    update cadence.profiles set name=payload->>'name',semester=payload->>'semester',
      target=(payload->>'target')::int,allowance=(payload->>'allowance')::int,revision=revision+1
      where owner=uid and revision=expected returning revision into next_revision;
  end if;
  if next_revision is null then return 0; end if;

  delete from cadence.tasks where owner=uid;
  delete from cadence.courses where owner=uid; -- cascades to classes and exams
  delete from cadence.expenses where owner=uid;
  delete from cadence.sessions where owner=uid;
  insert into cadence.courses (id,pos,title,credits,lab,quizzes,assignments,held,attended,points,marks)
    select x->>'id',n,x->>'title',(x->>'credits')::int,(x->>'lab')::boolean,(x->>'quizzes')::int,
      (x->>'assignments')::int,(x->>'held')::int,(x->>'attended')::int,(x->>'points')::numeric,nullif(x->'marks','null'::jsonb)
    from jsonb_array_elements(payload->'courses') with ordinality as a(x,n);
  insert into cadence.tasks (id,pos,title,course,type,date,done)
    select x->>'id',n,x->>'title',nullif(x->>'course',''),x->>'type',(x->>'date')::date,(x->>'done')::boolean
    from jsonb_array_elements(payload->'tasks') with ordinality as a(x,n);
  insert into cadence.classes (id,pos,course,slot,day,start,room)
    select x->>'id',n,x->>'course',(x->>'slot')::int,(x->>'day')::int,x->>'start',x->>'room'
    from jsonb_array_elements(payload->'classes') with ordinality as a(x,n);
  insert into cadence.exams (id,pos,course,type,date,start,minutes,room)
    select x->>'id',n,x->>'course',x->>'type',(x->>'date')::date,x->>'start',(x->>'minutes')::int,x->>'room'
    from jsonb_array_elements(payload->'exams') with ordinality as a(x,n);
  insert into cadence.expenses (id,pos,title,category,amount,date)
    select x->>'id',n,x->>'title',x->>'category',(x->>'amount')::int,(x->>'date')::date
    from jsonb_array_elements(payload->'expenses') with ordinality as a(x,n);
  insert into cadence.sessions (id,pos,minutes,date)
    select x->>'id',n,(x->>'minutes')::int,(x->>'date')::date
    from jsonb_array_elements(payload->'sessions') with ordinality as a(x,n);
  return next_revision;
end $$;

revoke execute on function public.cadence_load(), public.cadence_save(jsonb,integer) from public, anon;
grant execute on function public.cadence_load(), public.cadence_save(jsonb,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
