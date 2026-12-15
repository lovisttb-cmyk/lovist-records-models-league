# Lovist Records Model's League (LRML)

An independent league management platform under Lovist Records.

## Platforms
- Website
- Android application
- Windows-compatible installable web app (PWA)

## League structure
The league is planned for 60 registered models across six divisions, with 10 models per division:
1. Model's Premier League
2. Model's Championship
3. Model's Division 1
4. Model's Division 2
5. Model's Division 3
6. Model's Conference Division

Competition rules, assessment criteria, promotion and relegation regulations will be finalized and approved by Lovist Records before they are implemented as official rules.

## Planned technology
- Next.js, React and TypeScript
- Supabase (PostgreSQL, authentication and file storage)
- Capacitor for the Android application
- Progressive Web App support for Windows and desktop browsers

## Core modules
- Public league website
- Model registration and portfolios
- Divisions, seasons and league memberships
- Fixtures, judging, results and standings
- Promotion and relegation administration
- Awards, voting, media and notifications
- Role-based administration

## Development principles
- LRML will have its own repository, backend and identity, separate from Lovedependence.
- Never commit secrets or production credentials. Use environment variables and the provided `.env.example`.
- Do not publish real model data or public competition results without authorization.

## Project status
Initial repository setup. Detailed regulations, database design and implementation will be developed in stages.
