// Reports published through a reviewed pull request. Each entry is inserted once when the new version is
// deployed (INSERT OR IGNORE by slug), so an existing report is never overwritten. Add a report by
// appending an object below; `npm test` checks every field. See ../README.md, "Publishing a report".
export const BUNDLED_REPORTS=Object.freeze([
]);
