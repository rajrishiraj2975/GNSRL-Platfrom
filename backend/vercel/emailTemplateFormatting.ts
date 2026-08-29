const dateOnlyPattern = /^(\d{4}-\d{2}-\d{2})/;
const dateVariablePattern = /(?:^date$|_date$|_at$|_on$|_expiry$|_expires$)/;

export const emailDateOnly = (value: unknown) => {
  const source = String(value ?? "").trim();
  const direct = source.match(dateOnlyPattern)?.[1];
  if (direct) return direct;
  const parsed = new Date(source);
  return Number.isNaN(parsed.valueOf()) ? source : parsed.toISOString().slice(0, 10);
};

export const isEmailDateVariable = (variable: string) => dateVariablePattern.test(variable);

export const normalizeEmailTemplateValues = (values: Record<string, string>) => Object.fromEntries(
  Object.entries(values).map(([variable, value]) => [
    variable,
    isEmailDateVariable(variable) ? emailDateOnly(value) : value,
  ]),
);
