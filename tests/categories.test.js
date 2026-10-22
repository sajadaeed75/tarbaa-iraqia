import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('--- Running Automated Categories & Questions Validation Test Suite ---');

const categoriesDir = path.join(__dirname, '../src/data/categories');
const files = fs.readdirSync(categoriesDir).filter(f => f.endsWith('.ts'));

console.log(`Found ${files.length} category files.`);
assert(files.length === 19, `Expected 19 category files, got ${files.length}`);

let totalQuestions = 0;
const allIds = new Set();
const forbiddenShiaKeywords = ['المتنبي', 'أبو الطيب المتنبي', 'سيف الدولة', 'كافور الإخشيدي'];

files.forEach(file => {
  const catId = file.replace('.ts', '');
  const content = fs.readFileSync(path.join(categoriesDir, file), 'utf8');
  
  // Extract questions array JSON after =
  const start = content.indexOf('= [') + 2;
  const end = content.lastIndexOf(']') + 1;
  assert(start > 1 && end > 0, `Could not find array in ${file}`);
  
  const qs = JSON.parse(content.substring(start, end));
  console.log(`Checking ${catId}: ${qs.length} questions`);
  assert(qs.length >= 150, `Category ${catId} must have at least 150 questions, got ${qs.length}`);

  
  qs.forEach(q => {
    totalQuestions++;
    // 1. Strict Category ID matching
    assert.strictEqual(
      q.categoryId,
      catId,
      `Question ${q.id} in file ${file} has mismatched categoryId: ${q.categoryId} !== ${catId}`
    );

    // 2. ID uniqueness
    assert(
      !allIds.has(q.id),
      `Duplicate question ID detected: ${q.id}`
    );
    allIds.add(q.id);

    // 3. Valid point values
    assert(
      [200, 400, 600, 800, 1000].includes(q.points),
      `Question ${q.id} has invalid points: ${q.points}`
    );

    // 4. Non-empty text
    assert(q.question && q.question.trim().length > 5, `Question ${q.id} has empty question text`);
    assert(q.answer && q.answer.trim().length > 0, `Question ${q.id} has empty answer text`);

    // 5. Category-specific content checks:
    if (catId === 'shia') {
      forbiddenShiaKeywords.forEach(kw => {
        assert(
          !q.question.includes(kw) && !q.answer.includes(kw),
          `Shia category question ${q.id} contains forbidden keyword: ${kw}`
        );
      });
    }

    if (catId === 'iraqi_songs') {
      const forbiddenInSongs = ['لطمية', 'رادود', 'كربلاء', 'عاشوراء', 'واقعة الطف'];
      forbiddenInSongs.forEach(kw => {
        assert(
          !q.question.includes(kw) && !q.answer.includes(kw),
          `Iraqi Songs category question ${q.id} contains inappropriate keyword: ${kw}`
        );
      });
    }


    if (catId === 'husseini_latmiyat') {
      const forbiddenInLatmiyat = ['طالعة من بيت أبوها', 'عبرت الشط', 'بين العصر والمغرب'];
      forbiddenInLatmiyat.forEach(kw => {
        assert(
          !q.question.includes(kw) && !q.answer.includes(kw),
          `Husseini Latmiyat question ${q.id} contains song keyword: ${kw}`
        );
      });
    }
  });
});

console.log(`\n Total questions validated: ${totalQuestions}`);
console.log(' All 19 categories passed strict independent repository tests with 0 errors!');
