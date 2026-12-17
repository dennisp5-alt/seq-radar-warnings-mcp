# narr-2: revised narrative agreement thresholds (PROPOSAL; not implemented, not active)

**Status:** proposal only. Reports continue to use narr-1, which is frozen and named wherever it is used (report15-3).
Adopting narr-2 would need your approval. It would also need a new methodology version, recorded in an amendment to
the validation protocol before any prospective (P1) use. It never applies to the frozen v1 to v4 records.

## Why

narr-1 rules can describe genuinely different numbers with the same words. In the Christmas v4 Toowoomba record:

| narr-1 rule | Problem |
| --- | --- |
| Family probabilities are "similar" if they lie within 20 percentage points | 17.8 % and 32.4 % (a 14.6-point spread, nearly a 2× ratio) are called "similar" |
| An alternative is listed when a source's raw member fraction passes a fixed level | Sub-threshold changes (for example 3.9 → 5.9 %) make scenarios appear and disappear between versions (report15-3, R2: threshold crossing) |
| "Mostly dry" is used when every ensemble is below 20 % for 5 mm or more | It is a single cliff edge with no hysteresis |

## Proposed rules (narr-2), presentation and wording only

1. **Agreement across independent families: use spread and ratio together.**
   - "Close" when the family summaries differ by 10 points or less and the ratio is 1.5 or less.
   - "Differ" when they differ by more than 20 points or the ratio is above 2.
   - Otherwise "partly differ".
   - Always print the numbers.
   - Within-family values never count (as in report15-3, R1).
2. **Scenario listing with hysteresis.** A scenario is listed when it reaches the listing level. It is dropped only when it
   falls below a lower level (for example list at 5 % or more, drop below 3 %). This stops near-threshold flicker. Every
   listing change carries its report15-3 cause.
3. **Daily rainfall wording.**
   - "daily total of N mm or more", never "heavy rain" alone.
   - Intensity words (intense, flash flooding, severe rainfall) are only allowed with sub-daily intensity evidence,
     which no current record has.
4. **Lead-time statements.** These are worded as general expectations with a source citation, never as DWIE skill.
5. **No offshore-to-inland causal wording** unless all four linkage items are present (`offshoreAttribution`).

## Evaluation

These rules change wording, not forecasts. So there is no skill evaluation. Instead there are two checks, to be
registered before use:

- **Consistency check (proposed):** narr-1 and narr-2 wording are applied side by side to the development period
  (15 Nov to 10 Dec) only, and the number of wording flips between consecutive versions is counted.
- **Owner readability review:** a blinded side-by-side reading of the two wordings.

The numeric levels above (10 and 20 points, ratios 1.5 and 2, listing at 5 % and dropping below 3 %) are **proposed
values for review**. They are not derived from protected-period data.
