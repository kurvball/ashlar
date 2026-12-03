import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../package.json', import.meta.url));
const { Ajv2020 } = require('ajv/dist/2020.js');

const [folder, schema, file] = process.argv.slice(2);
const dir = fileURLToPath(new URL(`../${folder}/`, import.meta.url));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const ids = new Map();
for (const name of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
  const parsed = JSON.parse(readFileSync(`${dir}${name}`, 'utf8'));
  ajv.addSchema(parsed);
  ids.set(name.replace(/\.(schema|v1)\.json$/, ''), parsed.$id);
}
const validate = ids.has(schema) ? ajv.getSchema(ids.get(schema)) : null;
if (!validate) {
  console.error(`No ${schema} schema in ${folder}.`);
  process.exit(1);
}
const value = JSON.parse(readFileSync(file, 'utf8'));
const targets =
  schema === 'flow'
    ? value.flows.map((entry) => entry.flow)
    : schema === 'manifest'
      ? [value.manifest]
      : [value];
const failed = targets.flatMap((target) => (validate(target) ? [] : validate.errors));
if (failed.length > 0) {
  console.error(`${file} doesn't match ${schema}: ${JSON.stringify(failed, null, 2)}`);
  process.exit(1);
}
console.log(
  `${file.split('/').at(-1)} matches ${folder.split('/').at(-1)}'s ${schema} schema (${targets.length} checked).`,
);
