import { copyFileSync, existsSync } from 'node:fs';
import { seed } from '../src/lib/seed-data';

if (!existsSync('.env')) {
  copyFileSync('.env.example', '.env');
  console.log('.env aangemaakt (DEMO_MODE=true).');
}
seed().then((created) => {
  console.log(created ? 'Database + demo-gebruikers klaar.' : 'Database al klaar.');
  console.log('Start nu: npm run dev  ->  http://localhost:3000');
  process.exit(0);
});
