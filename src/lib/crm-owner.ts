// Display filtering only. Database RLS independently authorizes every request.
function canonicalOwner(value: string | null | undefined) {
  const name = (value ?? "").trim().toLowerCase();
  return name === "nuzhat" ? "nuzhat k" : name;
}

export function sameCrmOwner(left: string, right: string | null | undefined) {
  const expected = canonicalOwner(left);
  return Boolean(expected) && expected === canonicalOwner(right);
}

export function matchesCrmOwner(filter: string, owner: string | null | undefined) {
  return filter === "all" || sameCrmOwner(filter, owner);
}
