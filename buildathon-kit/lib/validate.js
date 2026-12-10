// Tiny JSON-schema-ish validator (type, required, properties, items, enum, min/max). No dependencies.
// Returns an array of error strings; empty array = valid.
export function validate(value, schema, path = '$') {
  const errs = [];
  const t = schema.type;
  const kind = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
  if (t) {
    const types = Array.isArray(t) ? t : [t];
    const ok = types.some((x) => x === kind || (x === 'integer' && Number.isInteger(value)) || (x === 'number' && kind === 'number'));
    if (!ok) { errs.push(`${path}: expected ${types.join('|')}, got ${kind}`); return errs; }
  }
  if (schema.enum && !schema.enum.includes(value)) errs.push(`${path}: ${JSON.stringify(value)} not in enum`);
  if (kind === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errs.push(`${path}: < minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errs.push(`${path}: > maximum ${schema.maximum}`);
  }
  if (kind === 'string') {
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errs.push(`${path}: longer than ${schema.maxLength}`);
    if (schema.minLength !== undefined && value.length < schema.minLength) errs.push(`${path}: shorter than ${schema.minLength}`);
  }
  if (kind === 'object') {
    for (const r of schema.required || []) if (!(r in value)) errs.push(`${path}.${r}: required`);
    for (const [k, s] of Object.entries(schema.properties || {})) if (k in value) errs.push(...validate(value[k], s, `${path}.${k}`));
  }
  if (kind === 'array') {
    if (schema.minItems !== undefined && value.length < schema.minItems) errs.push(`${path}: fewer than ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errs.push(`${path}: more than ${schema.maxItems} items`);
    if (schema.items) value.forEach((v, i) => errs.push(...validate(v, schema.items, `${path}[${i}]`)));
  }
  return errs;
}
