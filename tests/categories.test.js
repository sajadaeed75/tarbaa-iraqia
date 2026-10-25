import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('all categories have imageUrl and valid metadata', () => {
  const categoriesFile = fs.readFileSync(path.join(__dirname, '../src/data/categories.ts'), 'utf-8');
  assert.ok(categoriesFile.includes('INITIAL_CATEGORIES'));
  
  // Verify all 19 category cover images exist in public/categories
  const catIds = [
    'iraq', 'shia', 'football', 'sports', 'gaming_tech',
    'movies_anime', 'anime', 'science_nature', 'geography', 'history',
    'culture', 'language', 'food', 'music', 'nostalgia',
    'daily_cars', 'riddles', 'special', 'kullshi_kallash'
  ];
  
  for (const id of catIds) {
    const svgPath = path.join(__dirname, `../public/categories/${id}.svg`);
    assert.ok(fs.existsSync(svgPath), `Missing SVG cover for category: ${id}`);
    const svgContent = fs.readFileSync(svgPath, 'utf-8');
    assert.ok(svgContent.includes('<svg'), `Invalid SVG for ${id}`);
    assert.ok(categoriesFile.includes(`/categories/${id}.svg`), `categories.ts missing imageUrl for ${id}`);
  }
});

test('all 18 question files have zero corrupted questions and valid points', () => {
  const dir = path.join(__dirname, '../src/data/categories');
  const retiredQuestionFiles = new Set(['iraqi_songs.ts', 'husseini_latmiyat.ts']);
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.ts') && !retiredQuestionFiles.has(f));
  assert.strictEqual(files.length, 18, 'Expected 18 category question files');

  let totalQuestions = 0;
  for (const file of files) {
    const content = fs.readFileSync(path.join(dir, file), 'utf-8');
    const idx = content.indexOf('= [');
    const arrStart = content.indexOf('[', idx);
    const arrEnd = content.lastIndexOf(']') + 1;
    const questions = JSON.parse(content.substring(arrStart, arrEnd));
    
    totalQuestions += questions.length;
    for (const q of questions) {
      assert.ok(q.question && q.question.trim().length >= 10, `Question too short in ${file}: ${q.id}`);
      assert.ok(q.answer && q.answer.trim().length >= 1, `Answer empty in ${file}: ${q.id}`);
      assert.ok(!q.question.includes('??'), `Corrupted question text in ${file}: ${q.id}`);
      assert.ok(!q.answer.includes('??'), `Corrupted answer in ${file}: ${q.id}`);
      assert.ok(!q.question.includes('?'), `Literal ASCII question mark in Arabic question: ${q.id}`);
      assert.ok(q.question.trim().endsWith('؟'), `Question must end with Arabic question mark: ${q.id}`);
      assert.ok([100, 200, 400, 600, 1000].includes(q.points), `Invalid points in ${file}: ${q.id}`);
    }
  }
  assert.strictEqual(totalQuestions, 2620, 'Expected exactly 2620 questions');
});
