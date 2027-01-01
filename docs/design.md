# How Mockbook works

## Test rules and where they come from

| Rule | Source |
| --- | --- |
| Two modules per section, timed separately; no going back to a finished module | [Timing help page](https://bluebook.collegeboard.org/help-center/how-does-timing-work-bluebook) |
| 32 minutes for 27 questions, 35 minutes for 22 | [Test structure](https://satsuite.collegeboard.org/sat/whats-on-the-test/structure) |
| Time running out moves you on; directions text; typed-answer rules | [Bluebook test directions](https://satsuite.collegeboard.org/media/pdf/english-sat-test-directions-bb.pdf) |
| No finishing early on test day | [Finishing early](https://bluebook.collegeboard.org/help-center/can-i-finish-test-early) |
| 10-minute break after section one; unscheduled breaks keep the clock running | [Breaks](https://bluebook.collegeboard.org/help-center/how-do-breaks-work-bluebook) |
| The set of tools | [Testing tools](https://bluebook.collegeboard.org/students/tools) |
| Keyboard shortcuts | [Windows shortcuts](https://bluebook.collegeboard.org/help-center/windows-keyboard-shortcuts) |

Other module lengths keep the same pace: 33 questions get 39 minutes. Adaptive second modules are left out on purpose.

## Scanning (`src/scan/`)

1. **`pdf.ts`** draws each page. If a see-through image lies over a solid one, as with a watermark, only the solid one is drawn.
2. **`layout.ts`** finds question headers (a dark number badge beside a light bar), then cuts out the passage, question and options by looking at pixels. PDFs with real text also use the positions of `A)` to `D)`.
3. **`scan.ts`** runs Tesseract on picture pages. The text is used for highlighting, screen readers and guessing categories. It is never shown as the question.
4. **`key.ts`** reads each column of the answer key three times at different sizes. Row position decides the question number. Readings that disagree are marked unsure, and typed answers always ask for a look, because OCR can misread a digit the same way every time. If the number of key sections doesn't match the number of modules, the answers are left blank instead of landing on the wrong module.
5. **`classify.ts`** guesses the section and content domain from the wording.

A page that can't be cut is kept as a whole-page question rather than dropped.

## Scoring (`src/score.ts`)

The table is from the scoring guide for SAT Practice Test 7, a non-adaptive paper test with 66 Reading and Writing and 54 Math questions. Mockbook converts your share of correct answers to that scale and interpolates.

The guide gives a range for each raw score. Mockbook uses the upper end, because it was the closest match to a small set of real Bluebook practice scores. The likely range shown is 30 points either side for each section.

## Calculator

The calculators are Desmos's public [College Board pages](https://www.desmos.com/testing/collegeboard/graphing), embedded as they are. The Desmos API isn't used: its free tier covers personal use only, and a public site counts as commercial.

## Storage

**Second key (`src/keys.ts`).** `parseKey` reads a whole test's answers from text, and `compareKey` sets them against the current key. A match confirms the answer. A difference keeps the current answer and flags it. An answer of the wrong kind, such as a letter for a typed question, is replaced and flagged. There is no built-in AI call, because that would need an API key and would send the PDF to a server.

Tests, page pictures and attempts are in IndexedDB (`src/db.ts`). Reports are worked out from the current answer key each time they open, so correcting an answer also corrects past reports.
