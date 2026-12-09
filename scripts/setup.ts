import { appendFileSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { seed } from '../src/lib/seed-data';

if (!existsSync('.env')) {
  copyFileSync('.env.example', '.env');
  console.log('.env aangemaakt (DEMO_MODE=true).');
}
// Make sure an existing .env gets the keys added in later milestones.
let env = readFileSync('.env', 'utf8');
if (!/^AUTH_SECRET=(?!change-me)/m.test(env)) {
  const secret = randomBytes(32).toString('hex');
  env = /^AUTH_SECRET=/m.test(env) ? env.replace(/^AUTH_SECRET=.*$/m, `AUTH_SECRET=${secret}`) : `${env}\nAUTH_SECRET=${secret}\n`;
  writeFileSync('.env', env);
  console.log('AUTH_SECRET gegenereerd.');
}
if (!/^DEV_SHOW_MAGIC_LINK=/m.test(env)) appendFileSync('.env', '\nDEV_SHOW_MAGIC_LINK=true\n');
seed().then((created) => {
  console.log(created ? 'Database + demo-gebruikers klaar.' : 'Database al klaar.');
  console.log('Start nu: npm run dev  ->  http://localhost:3000');
  process.exit(0);
});
