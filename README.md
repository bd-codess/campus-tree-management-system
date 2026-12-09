# GreenCampus – Tree Plantation Tracker

A runnable React application for a campus tree register, care visits, care schedules, photo records, map, dashboard, reports and a clearly labelled mock AI care assistant.

## Requirements
- Node.js 18+ (recommended)
- npm

## Run locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite (normally http://localhost:5173).

## Demo access
The app starts in **local demo mode** and saves data in your browser's localStorage.
- Faculty coordinator: `faculty@campus.demo` / `demo123`
- Gardener: `gardener@campus.demo` / `demo123`
- Volunteer: `volunteer@campus.demo` / `demo123`

You can also choose a role from the login screen. This is for demonstration only, not production authentication.

## Included features
- Dashboard with totals, tree health, activity, upcoming care and charts
- Tree list, search, filters and interactive map (Leaflet + OpenStreetMap)
- Add/edit tree, unique tag validation and tree details
- Care visits and photo evidence
- Care schedule with create/complete/delete actions
- Role-aware UI for faculty, gardeners and volunteers
- CSV and PDF report exports
- AI Tree Care Assistant using labelled mock responses
- Responsive layout and seeded sample records

## Important production notes
This starter is a complete **frontend demonstration with browser-local persistence**. It is not yet a multi-user production service. localStorage is specific to one browser and can be cleared by the user. The demo login is not secure.

Before real campus use:
1. Create a Supabase project.
2. Create tables for `profiles`, `trees`, `care_visits`, `photos`, and `care_schedules`.
3. Add unique constraint on `trees.tag`.
4. Enable Row Level Security (RLS) and create policies for roles.
5. Use Supabase Auth instead of the demo login.
6. Store photos in a private Supabase Storage bucket and save their paths in `photos`.
7. Move any real AI API call to a secure server/edge function. Never expose secret API keys in browser code.

Suggested database fields:
- `trees(id uuid primary key, tag text unique not null, species text not null, location text, latitude double precision, longitude double precision, planted_on date, status text, notes text, created_at timestamptz)`
- `profiles(id uuid primary key, full_name text, email text, role text)`
- `care_visits(id uuid primary key, tree_id uuid references trees(id), volunteer_id uuid references profiles(id), date date, action text, note text)`
- `photos(id uuid primary key, tree_id uuid references trees(id), date date, path text)`
- `care_schedules(id uuid primary key, tree_id uuid references trees(id), assigned_to uuid references profiles(id), due_date date, action text, status text, note text)`

## Build
```bash
npm run build
```

## Deploy
Push this folder to GitHub and import the repository into Vercel. Use the default Vite build command `npm run build` and output directory `dist`.
