# Lid Close Alarm

A website built with [Webstorio](https://webstorio.com).

## Getting started

Install dependencies, then start the local dev server:

```bash
npm install
npx webstorio dev
```

The dev server renders your pages locally so you can preview changes before
pushing them.

## Project structure

```
.
├── brand/              Brand brief and design-system markdown
├── components/         Reusable components (e.g. _header, _footer)
├── pages/              Site pages, mapped to routes in webstorio.config.ts
├── schemas/            CMS / Form / App Data schema definitions (optional)
├── styles.css          Tailwind CSS entry (`@import "tailwindcss"`)
└── webstorio.config.ts Project configuration (features, branding, SEO)
```

## Feature schemas

Enable `content`, `form_and_survey`, and/or `app_data` in config, then add
JSON files under `schemas/`:

- `schemas/content/*.json` — CMS content types
- `schemas/forms/*.json` — forms
- `schemas/data/*.json` — App Data tables

`webstorio push` upserts them by `key`. Use `webstorio schema pull` to
download remote schemas, or `webstorio schema diff` to compare.

## Scripts

| Command                | Description                                             |
| ---------------------- | ------------------------------------------------------- |
| `npx webstorio dev`    | Preview the site locally                                |
| `npx webstorio status` | Show the project sync status                            |
| `npx webstorio update` | Update dependencies to the latest compatible versions   |
| `npx webstorio push`   | Push changes to Webstorio (runs lint + typecheck first) |
| `npx webstorio deploy` | Push and publish the site                               |
| `npm run lint`         | Check formatting with Prettier                          |
| `npm run typecheck`    | Type-check with TypeScript                              |

## Learn more

- [Webstorio documentation](https://webstorio.com/docs)
