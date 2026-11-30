/** @file Enforces the runtime HTTP/service/repository boundaries; complements behavioral tests. */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const compatibility = new Set([
  'server/repositories/mongo.js',
  'server/repositories/mongo-payments.js',
  'server/repositories/payment-records.js',
  'server/repositories/sqlite.js',
]);
const databaseCall =
  /\.(?:c|collection|prepare|findOne|findOneAndUpdate|insertOne|updateOne|updateMany|replaceOne|deleteOne|deleteMany|aggregate|countDocuments|startSession|commitTransaction|abortTransaction)\s*\(/;
const mongoOperator =
  /["']?\$(?:match|set|unset|expr|lookup|facet|group|switch|unionWith|in|nin|ne|gte|gt|lte|lt|exists|regex|options|dateAdd|ifNull|inc|currentDate|setOnInsert|and|or)\b["']?\s*:/;

export function architectureIssues(filename, content) {
  const name = filename.replaceAll('\\', '/'),
    issues = [];
  const http = name.startsWith('server/http/');
  const service = name.startsWith('server/services/');
  const domain = name.startsWith('server/domain/');
  const repository = name.startsWith('server/repositories/') && !compatibility.has(name);
  if ((http || service || domain) && databaseCall.test(content))
    issues.push('Database commands belong in repositories');
  if ((http || service || domain) && mongoOperator.test(content))
    issues.push('MongoDB query construction belongs in repositories');
  if (service && /\.(?:writeHead|end)\s*\(/.test(content))
    issues.push('HTTP responses belong in controllers');
  for (const [, specifier] of content.matchAll(
    /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["']([^"']+)["']/g,
  )) {
    const destination = specifier.startsWith('.')
      ? relative(process.cwd(), resolve(dirname(resolve(filename)), specifier)).replaceAll(
          '\\',
          '/',
        )
      : specifier;
    if ((http || service || domain) && /^(?:mongodb(?:\/|$)|node:sqlite$)/.test(destination))
      issues.push('Database drivers belong in repositories');
    if (http && destination.startsWith('server/repositories/'))
      issues.push('Controllers must call services, not repositories');
    if ((service || domain) && destination.startsWith('server/http/'))
      issues.push('Business logic must not depend on HTTP controllers');
    if (repository && /server\/(?:services|http)\//.test(destination))
      issues.push('Repositories must not invoke business services or controllers');
    if ((http || service) && /^server\/(?:store|users|email)\.js$/.test(destination))
      issues.push('Runtime layers must not depend on the legacy SQLite modules');
  }
  return [...new Set(issues)];
}

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = directory + '/' + entry.name;
    return entry.isDirectory()
      ? files(path)
      : path.endsWith('.js') && !path.endsWith('.test.js')
        ? [path]
        : [];
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let failures = 0;
  for (const file of files('server'))
    for (const issue of architectureIssues(file, readFileSync(file, 'utf8'))) {
      console.error(`${file}: ${issue}`);
      failures++;
    }
  if (failures) process.exitCode = 1;
  else console.log('HTTP, service and repository boundary checks passed.');
}
