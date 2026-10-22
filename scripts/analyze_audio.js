import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const baseDir = path.resolve(__dirname, '../src/data/categories');
['iraqi_songs.ts', 'husseini_latmiyat.ts'].forEach(f => {
  const content = fs.readFileSync(path.join(baseDir, f), 'utf8');
  const ids = [...content.matchAll(/"youtubeId":\s*"([^"]+)"/g)].map(m => m[1]);
  console.log(f, 'count:', ids.length, 'sample:', ids.slice(0, 10));
});
