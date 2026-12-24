# Akhilesh's Corner

The public pages are static GitHub Pages files. Supabase provides the live content store, email-link authentication, and public media storage. The public website can be read by anyone; changes are restricted in the database to the verified administrator address in `site-config.js` and `supabase/schema.sql`.

## Enable live editing

1. Create a Supabase project and open its SQL Editor.
2. Run [`supabase/schema.sql`](supabase/schema.sql). It creates the public content row, read-only visitor access, administrator-only update policies, and a public media bucket whose uploads are administrator-only.
3. In Supabase Authentication, invite `shahakhilesh856@gmail.com`. The admin login uses a verified email sign-in link and does not allow creating a user from the website.
4. Set the Supabase **Site URL** and add this exact redirect URL under Authentication → URL Configuration:
   `https://akhileshshshahaha.github.io/public/admin.html`
5. In `site-config.js`, set `supabaseUrl` to the project's URL and `supabaseAnonKey` to its public anon key. Never put a `service_role` or secret key in this repository or browser code.
6. Publish the changed files. GitHub Pages is configured to publish from `main` / `docs`; copy the site files, `site-pages.js`, `site-public.js`, `site-api.js`, `site-config.js`, and `site.css` there as well as to the repository root.
7. Open `https://akhileshshshahaha.github.io/public/admin.html`, request a sign-in link, and open the email link on the same device. Edit the forms and save; changes are then read live by the public pages.

## Email sign-in limit

Supabase hosted projects expose email sending limits in the dashboard rather than in `schema.sql`. Open **Project Settings → Auth → Rate Limits** (or the equivalent **Authentication → Rate Limits** section), set the email/MFA sign-in limit to `10`, and save. Supabase commonly applies its email rate-limit slider as a per-hour value rather than a rolling 24-hour total; use a custom application-level queue or database counter if an exact 10 emails per day policy is required.

The site shows its bundled sample content until Supabase is configured. Uploaded photos, videos, and audio are public because they appear on the public website; only the administrator can upload them. Admin sessions are kept in the current browser tab.

## Editable content

The admin page includes a page builder for the home and lists pages. The verified admin can add, remove, reorder, and edit text, tables, lists, definitions, image/video/audio/PDF/file, contact-form, and graphic sections; set section animations; and adjust site name, tagline, footer, and colors. Media and files can be uploaded (50 MB maximum) or set by public HTTP(S) URL. PDF and file sections appear as downloadable cards. Visitor contact forms open the visitor's email app with the entered details; they do not store or send submissions through the site. Public pages render this content from the same Supabase record.

The published docs copy must include `site-pages.js` as well as the existing JavaScript modules; both copies of `site.css` and the page files should be kept in sync.
