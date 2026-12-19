const contactLabel = /^(?:contact(?: name| person)?|name)\s*:\s*(.+)$/i;
const person = "[\\p{L}][\\p{L}.'’-]*(?:[ \\t]+[\\p{L}][\\p{L}.'’-]*){0,4}?";
const phone = "\\+?\\d[\\d ().-]{5,}\\d";
const kind =
  "(?:phone\\s*[12]|mobile\\s*[12]|(?:alternate|alt|secondary)(?:\\s+(?:mobile|phone|number))?|landline|telephone|office(?: phone| number)?|contact number|phone number|mobile number|phone|mobile|number|tel)";
const trailingName = `(?:\\s*\\((${person})\\)|\\s+(?:for|[-–—])\\s*(${person}))`;
const namedPrefix = new RegExp(
  `^(${person})\\s+(${kind})\\s*:?\\s*(${phone})(?:${trailingName})?$`,
  "iu",
);
const nameThenNumber = new RegExp(
  `^(${person})\\s*(?::|[–—]|\\s+-)\\s*(${phone})(?:${trailingName})?$`,
  "iu",
);
const numberThenName = new RegExp(`^(?:(${kind})\\s*:?\\s*)?(${phone})${trailingName}$`, "iu");
const labelWithName = new RegExp(`^(${kind})\\s*\\((${person})\\)\\s*:?\\s*(${phone})$`, "iu");
const phoneKind = new RegExp(`^${kind}$`, "iu");
const unlabelledOwnerPhone = new RegExp(`^(?:${kind}\\s*:?\\s*)?(${phone})$`, "iu");
const normalize = (name: string) =>
  name
    .trim()
    .replace(/['’]s$/i, "")
    .replace(/^(?:mr|mrs|ms|dr)\.?\s+/i, "")
    .toLowerCase()
    .replace(/\s+/g, " ");

type Contact = { line: number; name: string };
type NamedPhone = { number: string; names: string[]; kind: string };

function matchingContacts(name: string, contacts: Contact[]) {
  const wanted = normalize(name);
  return contacts.filter(
    (contact) =>
      contact.name === wanted || (!wanted.includes(" ") && contact.name.split(" ")[0] === wanted),
  );
}

function namedPhone(line: string, isFieldLabel: (label: string) => boolean): NamedPhone | null {
  const prefix = namedPrefix.exec(line);
  if (prefix && !phoneKind.test(`${prefix[1]} ${prefix[2]}`)) {
    return {
      names: [prefix[1]!, ...(prefix[4] || prefix[5] ? [prefix[4] ?? prefix[5]!] : [])],
      kind: prefix[2]!,
      number: prefix[3]!,
    };
  }
  const namedLabel = labelWithName.exec(line);
  if (namedLabel) return { names: [namedLabel[2]!], kind: namedLabel[1]!, number: namedLabel[3]! };
  const direct = nameThenNumber.exec(line);
  if (direct && !isFieldLabel(direct[1]!) && !phoneKind.test(direct[1]!)) {
    return {
      names: [direct[1]!, ...(direct[3] || direct[4] ? [direct[3] ?? direct[4]!] : [])],
      kind: "",
      number: direct[2]!,
    };
  }
  const suffix = numberThenName.exec(line);
  return suffix
    ? { names: [suffix[3] ?? suffix[4]!], kind: suffix[1] ?? "", number: suffix[2]! }
    : null;
}

function phoneLabel(value: string) {
  if (/landline|telephone|office|^tel$/i.test(value)) return "Landline";
  if (/\b(?:alt(?:ernate)?|secondary)\b|\b(?:phone|mobile)\s*2$/i.test(value)) return "Phone 2";
  return "Phone 1";
}

/** Remove named channels from positional parsing, then put each safe match in its own block. */
export function routeNamedLeadPhones(raw: string, isFieldLabel: (label: string) => boolean) {
  const lines = raw.split(/\r?\n/);
  const contacts = lines.flatMap((line, index) => {
    const name = contactLabel.exec(line.trim())?.[1];
    return name ? [{ line: index, name: normalize(name) }] : [];
  });
  const warnings: string[] = [];
  const named = new Map<
    string,
    { owner?: number; label: string; number: string; source: string }[]
  >();
  const remaining = lines.map((source) => {
    const entry = namedPhone(source.trim(), isFieldLabel);
    if (!entry) return source;
    const digits = entry.number.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) return source;
    const owners = entry.names.map((name) => matchingContacts(name, contacts));
    const first = owners[0]?.[0]?.line;
    const owner =
      first !== undefined &&
      owners.every((matches) => matches.length === 1 && matches[0]?.line === first)
        ? first
        : undefined;
    const items = named.get(digits) ?? [];
    items.push({
      ...(owner !== undefined ? { owner } : {}),
      label: phoneLabel(entry.kind),
      number: entry.number,
      source: source.trim(),
    });
    named.set(digits, items);
    return "";
  });

  for (const [index, line] of remaining.entries()) {
    const number = unlabelledOwnerPhone.exec(line.trim())?.[1];
    if (number && named.has(number.replace(/\D/g, ""))) remaining[index] = "";
  }
  for (const entries of named.values()) {
    const first = entries[0]!;
    if (first.owner === undefined || entries.some((entry) => entry.owner !== first.owner)) {
      warnings.push(
        ...entries.map((entry) => `Review phone number (contact unclear): ${entry.source}`),
      );
      continue;
    }
    remaining[first.owner] += `\n${first.label}: ${first.number}`;
  }
  return { text: remaining.join("\n"), warnings };
}
