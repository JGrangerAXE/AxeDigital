begin;

alter table public.job_postings add column benefitted boolean not null default false;

create table public.standard_benefits (
  singleton boolean primary key default true check (singleton),
  items text[] not null check (
    array_ndims(items) = 1 and cardinality(items) between 1 and 30
    and array_position(items, null) is null
    and char_length(array_to_string(items, '')) <= 3600
    and not ('' = any(items))
  )
);

insert into public.standard_benefits (items) values (array[
  'Medical insurance', 'Dental insurance', 'Vision insurance', 'Life insurance',
  '401(k)', 'Vacation', 'Paid holidays', 'Short-term disability',
  'Long-term disability', 'Paid time off'
]);

alter table public.standard_benefits enable row level security;
alter table public.standard_benefits force row level security;
revoke all on public.standard_benefits from public, anon, authenticated, service_role;
grant select on public.standard_benefits to anon, authenticated, service_role;
grant update (items) on public.standard_benefits to service_role;
create policy "Read standard benefits" on public.standard_benefits
  for select to anon, authenticated using (true);

commit;
