const LABEL_SEPARATOR = /[,，;\n]+/;

export function parseLabelClasses(value: string): string[] {
  const seen = new Set<string>();
  const classes: string[] = [];

  for (const item of value.split(LABEL_SEPARATOR)) {
    const label = item.trim();
    const key = label.toLocaleLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    classes.push(label);
  }

  return classes;
}

export function formatLabelClasses(value: string): string {
  return parseLabelClasses(value).join(", ");
}
