# Taiwan AI Money Planner 💰

A client-side budgeting and expense-tracking web app for **international students and foreigners living in Taiwan**.
Built as the **NDHU AIAA Final Project**.

🌐 **Live demo:** https://lelaki-biasa.github.io/ndhu-aiaa-taiwan-money-planner/

## Features

- **Multi-currency conversion** — income and savings goals in TWD, USD, IDR, VND, PHP, MYR, THB, JPY, KRW or EUR.
- **City benchmarks** — student/worker living-cost comparisons for Hualien, Taipei, New Taipei, Taichung, Tainan and Kaohsiung.
- **Customizable fixed costs** — rent, phone, TPASS, utilities… add, rename, edit or remove items (saved in `localStorage`).
- **Natural-language expense logger** — type `7-11 coffee 55, bento 120, rent 15,000` and it is parsed, categorized and totalled.
- **Daily expense calendar** — per-day meal logging (breakfast/lunch/dinner), monthly totals, top category and category progress bars.
- **One-click monthly PDF report** — `Print / Save PDF` builds a clean itemized report (`@media print`).
- **Dual AI mode**
  - *Smart Local AI* (default): rule-based advisor + Q&A engine, runs 100 % offline, 0 API tokens.
  - *Gemini Live AI* (optional): paste a Gemini API key (stored only in `sessionStorage`) for generative advice, with automatic fallback to the local AI on any error or timeout.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | UI layout: profile form, dashboard KPIs, donut chart, calendar, AI advisor, Q&A, API modal, print report |
| `styles.css` | Responsive grid, components, `@media print` report styles, accessibility helpers |
| `app.js` | Currency rates, city benchmarks, expense parser, local AI engine, calendar state, PDF report, Gemini integration |
| `favicon.svg` | Tab icon |

## Run locally

No build step and no backend — just open the file:

```bash
# either open index.html directly in a browser, or serve the folder:
npx serve .
```

## Verify

```bash
node --check app.js          # syntax check
```

## Deployment

GitHub Pages serves the `main` branch root (`/`). Commit and `git push` to update the live URL.

## Tech

Pure HTML + CSS + vanilla JavaScript. No frameworks, no dependencies, no build tooling.
