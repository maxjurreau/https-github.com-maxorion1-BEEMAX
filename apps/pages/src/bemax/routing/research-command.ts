/** Recognise only an explicit request to create a research workflow. */
export function researchWorkflowCommand(input: string): string | null {
  const match = input.trim().match(/^create\s+(?:a\s+)?(research\s+)?workflow\s*:\s*([\s\S]+)$/i);
  if (!match) return null;
  let name = match[2]!.trim();
  if ((name.startsWith('"') && name.endsWith('"')) || (name.startsWith("“") && name.endsWith("”"))) name = name.slice(1, -1).trim();
  if (!name || (!match[1] && !/^research\b/i.test(name))) return null;
  return name;
}
