# Mockbook

Turn a practice test PDF into a timed, on-screen digital SAT practice test that works like test day.

Upload a PDF, and Mockbook finds the questions, splits them into modules, reads the answer key and runs the test with the same timing and tools as the real app. When you finish, you get a score estimate and a report for every question.

Everything runs in your browser. There is no server and no account, and your PDFs never leave your computer.

![The dashboard](docs/dashboard.png)

![The Check Your Work page](docs/review-page.png)

## What it does

**Test day, on screen**
- 32 minutes per Reading and Writing module, 35 per Math module, and a 10-minute break
- A timer you can hide, with a 5-minute warning; time running out moves you on
- Desmos graphing and scientific calculators (Desmos's own College Board version)
- Reference sheet, highlights and notes, line reader, option eliminator, mark for review, question menu and zoom
- Typed answers with the official length rules and an answer preview
- The same keyboard shortcuts as Bluebook on Windows
- Practice timing (move on early) or test-day timing (each module lasts its full time)
- Progress saved as you go, so a refresh or a crash loses nothing

**Scanning you can trust**
- Questions are always shown as pictures cut from your PDF, never as recognised text, so maths and graphs can't be garbled
- A check page puts the original page beside the result and flags any answer that was hard to read or doesn't fit its question
- A second answer key can be compared with the first. Matching answers are confirmed, and you decide the rest
- You can fix answers at any time, even after the test, and the report updates

**Your progress in one place**
- Past tests with their scores, your score over time and your weakest categories

**A report like the real one**
- Results for the 8 content domains, and your answer beside the correct one for every question
- Review any question, sort the table, and download the report as a PDF

![The score report](docs/report.png)

## Check the answer key

Keys inside practice PDFs can be wrong, and a scan can misread them. Comparing two independent keys catches most of both.

1. Choose **Answer key** on a test, then **Copy the prompt**.
2. Paste it into Gemini, Claude or another AI chat with your test PDF attached. It asks the AI to solve every question instead of copying the PDF's key.
3. Paste the reply back, or upload a key as a text file, PDF or screenshot.

You only look at the answers where the two keys differ. AI makes mistakes too, so two keys that agree are strong evidence, not proof.

A typed key looks like this. Module headings are optional if every module starts again from 1:

```
Math Module 1
1. B
2. 23/30
```

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```
npm install
npm run dev
```

Then open the address it prints.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts a local development server |
| `npm test` | Runs the tests |
| `npm run build` | Checks types and builds the site into `dist/` |
| `npm run preview` | Serves the built site |

`dist/` is a plain static site, so any static host works. Pushing to `main` deploys it to GitHub Pages through `.github/workflows/deploy.yml`.

## Which PDFs work

| PDF | Result |
| --- | --- |
| Screenshots of a Bluebook-style test, one question per page | Fully supported, including a key page such as `1a 2b 3(28)` |
| College Board's paper practice tests | Questions are fully supported. Their key is a separate file, with modules side by side, which Mockbook can't read, so use the prompt in **Answer key** or paste one module at a time |
| Anything else | Each page becomes one question with A to D buttons. You can fix the type, answer and modules by hand |

Scanning a 99-page picture PDF took about 55 seconds on a 16-thread laptop. The first scan downloads the text reader, so it needs an internet connection. So does the calculator.

## Good to know

- **Scores are estimates.** They come from College Board's published table for its paper practice tests, scaled to the length of your test. The real test is adaptive, so an official score can differ. The dashboard links to OnePrep's calculator for a second estimate. See [docs/design.md](docs/design.md).
- **Categories are guesses.** PDFs don't label them. Reading and Writing questions use standard wording, so those are reliable. Math is rougher. You can change any of them on the check page.
- **Tests live in one browser.** Clearing site data deletes them, and they don't sync between devices.
- **Only upload material you have the right to use.** `.gitignore` blocks PDFs so test material doesn't end up in this repository.

## Licence

[MIT](LICENSE). Mockbook is an independent project. It is not affiliated with or endorsed by College Board or Desmos. SAT and Bluebook are trademarks of College Board.
