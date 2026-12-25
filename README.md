# AETHER

A private app for training, habits, money, food and study, all on your own device.

**AETHER is a modified version of [openGym](https://github.com/DuarteSantos8/openGym) by Duarte Santos and contributors.** The gym side, including its exercise library, routines and workout tracking, is their work. I added the life side described below. This is a non-commercial project and is not run or endorsed by openGym.

![AETHER home screen](docs/aether/home.png)

## What I added

- **Home:** one daily score, today's focus and quick actions.
- **Habits:** daily check-ins, streaks and a 24-week heatmap.
- **Tasks and goals:** priorities, subtasks, repeats and milestones.
- **Money:** income, spending, budgets, savings and net worth, in rupees by default.
- **Food:** Indian and gym foods, meal presets, water, and **Quick log**: type `3 boiled eggs + 2 roti + 200g curd` and it works out the calories and protein.
- **Study, journal, memories, contacts and calendar.**
- **Character:** real activity earns XP and unlocks 17 hero forms.

| Food and Quick log | Habits |
|---|---|
| ![Food and Quick log](docs/aether/nutrition.png) | ![Habits](docs/aether/habits.png) |

| Money | Character |
|---|---|
| ![Money](docs/aether/finance.png) | ![Character](docs/aether/battle.png) |

The photos use made-up data.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
cd frontend
npm ci
npm run dev
```

Open the address it prints, usually http://localhost:5173.

## Tests

```sh
cd frontend
npm run typecheck
npx vitest run src/tests
```

## What is not included

- **3D models.** The versions I use at home come from sources that do not allow sharing the files, so this copy shows the hero artwork instead.
- **A ready-made Android app.** `npm run build:android` prepares the web part. You then need Android Studio and your own signing key.

## Licence

The code is under the [GNU AGPL v3](LICENSE), like openGym. The exercise pictures and animations are **not** covered by it: they belong to Gym visual, and [NOTICE.md](NOTICE.md) explains what is allowed.

## AI used

I built my additions with AI help: Google Antigravity for most of the screens, and Claude Code for Quick log, fixes, tests and this guide.
