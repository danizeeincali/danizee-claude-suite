# /w-file-import

File import: add "bring your data in from a file" to this project's app. The person picks a file (CSV, TSV or JSON), sees a preview with every problem flagged, imports only after they confirm, and can undo the whole import in one step. It is built in the app's own stack (its screens, its database, its tests). The kit's `file-import` verb is the contract: it writes the hard files and what a correct importer reports for each, and its reference engine shows the intended behaviour. The feature is done when the app's importer gives the same answers on every hard file.

## Usage
```
/w-file-import <what to import>            (e.g. "contacts from a spreadsheet", "transactions from a bank CSV")
/w-file-import --try                       (run the reference engine on the hard files in a scratch folder; touches no app code)
/import                                    (alias)
```

## The flow the person sees

1. **Pick a file.** One button or drop area. Accept `.csv`, `.tsv`, `.txt` and `.json`; refuse anything over the size limit before reading it.
2. **Preview.** Nothing is saved yet. Show: how many rows will import, how many are skipped and why (line number and reason, in plain words), duplicates inside the file (first one wins), rows already in the app (same key), columns that will be ignored, formula-like cells, and the encoding when it was guessed (with a few names so accents can be checked). If the file was already imported, say so and point to the undo.
3. **Confirm.** One button: "Import N rows". Nothing is written before this press. If the data changed since the preview, preview again.
4. **Done, with undo.** Say how many imported and how many were skipped, and offer "Undo this import". Undo removes exactly the rows of that import, nothing else, and it stays in an import history list.

## Protocol

### 1. Read the app (no code yet)
Find where the records live (table or collection), how a record is created today (form, API route, model), what makes two records the same (the key: email, SKU, account + date + amount...), and how the app's tests run. If there is no obvious key, pick one, say which, and say how the person can change it. Write the import schema in the kit's shape:

```json
{ "key": ["email"], "columns": { "name": {"type":"text","required":true}, "email": {"type":"email","required":true},
  "amount": {"type":"number"}, "joined": {"type":"date"} } }
```
Types: `text`, `number`, `integer`, `date` (YYYY-MM-DD only: 03/04/2026 is ambiguous, so it is a skipped row with a clear reason, not a guess), `email`, `boolean`.

### 2. See the intended behaviour
```
K="node .claude/helpers/kit/cli.js file-import"
$K fixtures --out .claude/kit/file-import/fixtures         # 11 hard files + schema.json + expected.json
$K preview --file <fixture> --schema <schema> --md          # the preview a person should see
$K apply --preview <id> --confirm                           # refused without --confirm, refused for a repeat
$K undo --batch <id> --store <store>                        # removes exactly that import
```
The hard files: a clean file; the same file again (a repeat: refused); bad rows (not a number, empty required, bad email, ambiguous and impossible dates, a short row, an unknown column); duplicates (inside the file, with case and spaces differing, and against saved rows); UTF-8 with a BOM and semicolons; UTF-16 LE; Windows-1252 (guessed, flagged); a formula-like cell and a quoted line break; a missing required column (the whole file refused); JSON with a non-object; UTF-16 with no BOM (refused, with a way out). `expected.json` holds the counts a correct importer reports for each, run in order against an empty store, and the total rows at the end.

### 3. Build it in the app
Keep the three steps apart in the code: **parse** (bytes to rows, encoding and delimiter detection, no writes), **preview** (rows + current data to a classified list, no writes), **apply** (one transaction: insert the ok rows tagged with an import id, write an import record with the file's hash). **Undo** deletes by import id in one transaction and marks the import undone. Rules that are easy to get wrong:
- Read bytes and detect the encoding (BOM first, then strict UTF-8, then Windows-1252 flagged as a guess). Never decode with a default and hope.
- A repeat is a file whose hash matches an import that is not undone. Refuse it and point at the undo; a file that only overlaps shows its overlap as "already there".
- Compare keys trimmed, lowercased and Unicode-normalised.
- Store formula-like cells as text; if the app ever exports to CSV, prefix them so a spreadsheet does not run them.
- Never trust a row count for the confirm: apply what the preview showed, or preview again if the data moved.
- Large files: cap the size and the rows, and stream or chunk where the stack allows.

### 4. Prove it against the contract
Write the app's tests from `expected.json`: one test per hard file, in order, asserting the counts, the encoding, the refusals and the final row total, plus undo of the last import. Use the fixture bytes as they are (do not re-save them in an editor: that changes the encoding). Then run the app and import one fixture by hand through the real screen, checking that the preview reads well to someone who did not build it. A test that the old code also passes proves nothing: show the new tests failing before the feature, or name why that is not possible.

### 5. Hand over
Reply with: where the import button lives, the key chosen, which hard files pass, what was left out, and the undo path. Record anything non-obvious in `docs/solutions/` the usual way, then `/bc`.

## Rules
- Nothing is written before the person confirms. No "auto import".
- Undo is one action and removes the whole import, never part of it.
- Every skipped row says why, with its line number.
- `--try` runs step 2 only, in a temporary folder, and changes no app code.
