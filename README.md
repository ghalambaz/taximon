# Taximon

A German tax game: its own app, built on [Interactive Core](../interactive-core-lib). Parts A (employee) and B (money moves) are ready; C (one-person company) and D (GmbH) are planned.

## The app

```sh
make run        # build and open the app window (http://127.0.0.1:7788)
make install    # add Taximon to your app menu
make test
```
Data is in `~/.taximon`.

## Law library and advisor

```sh
make laws          # download or update the federal tax laws (also a button on the Advisor page)
ant auth login     # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

- Source: gesetze-im-internet.de (Federal Ministry of Justice). Stored in `~/.taximon/laws.db` (SQLite):
  paragraphs, full-text index, citation graph, and replaced versions from each update on.
- Not included: BMF letters, court decisions, state law (for example church tax), and older versions from before the first import.
- AI services (AI settings page): Claude API, the Claude Code program, OpenAI, Gemini, Mistral, OpenRouter,
  Ollama, or any OpenAI-compatible server. Keys are stored in `~/.taximon/ai.json`, readable by you only.
- Every question, the paragraphs found for it and (only if you tick it) your report numbers go to the service
  you chose. With Ollama they stay on your computer.
- Personal use. Giving tax advice to others is restricted by the Steuerberatungsgesetz. Building needs `../interactive-core-lib` (icore, branch `core-library`).
Lessons are built into the program: rebuild after editing them.

## As an icore track

```sh
icore link .                # show it in the dashboard
icore check .
node test/tax.test.js       # test the tax rules
```

## A new tax year
1. Add the year to `RULES` in `widgets.js` (tariff §32a, soli limit, commute rate, pension cap, child amounts, deadlines).
2. Update the numbers in `lessons/` and check constants outside `RULES` (free line €1,230, childcare, home bonus).
3. Run the tests.

Rules as of 31 December 2026. The 2027 reform was not law then. Estimates for learning, not tax advice.

## Start and stop

`make run` starts the app and replaces a copy that is already running. `make stop` stops it, as does **Stop Taximon** in the menu.

## Wage statement

`/statement.html` explains every row. A text PDF can fill the rows (needs `pdftotext` from poppler-utils); it is read on this computer and not stored.
