create table if not exists public.site_content (
  id smallint primary key check (id = 1),
  content jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.site_content enable row level security;

drop policy if exists "site content is readable by visitors" on public.site_content;
create policy "site content is readable by visitors"
  on public.site_content
  for select
  to anon, authenticated
  using (true);

drop policy if exists "only the verified admin can update site content" on public.site_content;
create policy "only the verified admin can update site content"
  on public.site_content
  for update
  to authenticated
  using (
    auth.uid() is not null
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'shahakhilesh856@gmail.com'
  )
  with check (
    auth.uid() is not null
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'shahakhilesh856@gmail.com'
  );

grant select on public.site_content to anon, authenticated;
grant update on public.site_content to authenticated;

insert into public.site_content (id, content)
values (
  1,
  $content$
  {
    "about": "A personal page about friends, learning, and a few favorite things. Akhilesh enjoys learning new skills, treating people with respect, and helping friends.",
    "friends": [
      {"number":"101","name":"Akhilesh 😇","result":"87.8%"},
      {"number":"102","name":"Samiksha 😎","result":"99.9%"},
      {"number":"103","name":"Arushi 😍","result":"94.8%"},
      {"number":"104","name":"Maryam 😻","result":"89.4%"},
      {"number":"105","name":"Shivam 😉","result":"90%"},
      {"number":"105.5","name":"Amreen 🤏","result":"96.7%"},
      {"number":"106","name":"Rohit 🫡","result":"100%"},
      {"number":"107","name":"Neeraj 🦁","result":"82.7%"},
      {"number":"108","name":"Rajat 🏏","result":"99.5%"},
      {"number":"109","name":"Aditya 🤠","result":"87%"},
      {"number":"110","name":"Harshit 🤩","result":"98.9%"}
    ],
    "workshops": [
      {"skill":"Communication skills","days":"Monday and Wednesday"},
      {"skill":"Conversation skills","days":"Friday and Saturday"}
    ],
    "lists": {
      "fruits": ["Apple", "Mango", "Orange"],
      "terms": [
        {"term":"HTML","definition":"HyperText Markup Language defines the structure of web pages."},
        {"term":"SGML","definition":"Standard Generalized Markup Language is a standard for defining markup languages."}
      ]
    },
    "media": {
      "photoUrl":"https://akhileshshshahaha.github.io/public/WhatsApp%20Image%202026-12-04%20at%204.07.31%20PM%20(1).jpg",
      "audioUrl":"https://akhileshshshahaha.github.io/public/Akhilesh%20.mp3.m4a"
    },
    "branding": {
      "siteName":"Akhilesh Tech Hub",
      "tagline":"A personal space · Always learning",
      "footerText":"Made with curiosity by Akhilesh.",
      "accentColor":"#eab308",
      "backgroundColor":"#fffbea",
      "surfaceColor":"#fffef3",
      "textColor":"#3d3510"
    }
  }
  $content$::jsonb
)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit)
values ('site-media', 'site-media', true, 52428800)
on conflict (id) do update
set public = true, file_size_limit = 52428800;

drop policy if exists "site media is publicly readable" on storage.objects;
create policy "site media is publicly readable"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'site-media');

drop policy if exists "only the verified admin can upload site media" on storage.objects;
create policy "only the verified admin can upload site media"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'site-media'
    and auth.uid() is not null
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'shahakhilesh856@gmail.com'
  );
