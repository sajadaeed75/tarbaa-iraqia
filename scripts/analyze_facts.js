import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const categoriesDir = path.resolve(__dirname, '../src/data/categories');

const files = fs.readdirSync(categoriesDir).filter(f => f.endsWith('.ts'));

const allQuestions = [];
for (const file of files) {
  const content = fs.readFileSync(path.join(categoriesDir, file), 'utf8');
  const start = content.indexOf('= [') + 2;
  const end = content.lastIndexOf(']') + 1;
  const qs = JSON.parse(content.substring(start, end));
  allQuestions.push(...qs);
}

function normalize(text) {
  return (text || '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[؟?!.,:;؛،\-_–—"'"«»()[\]{}*#~`\/\\|<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// Check pairs with high text similarity between question or answer
const pairs = [];
for (let i = 0; i < allQuestions.length; i++) {
  const qA = allQuestions[i];
  const wordsQA = new Set(normalize(qA.question).split(' ').filter(w => w.length > 3));
  const normAnsA = normalize(qA.answer);
  
  for (let j = i + 1; j < allQuestions.length; j++) {
    const qB = allQuestions[j];
    const normAnsB = normalize(qB.answer);
    
    // Check if answers are very similar or identical
    const sameAns = normAnsA === normAnsB || (normAnsA.includes(normAnsB) && normAnsB.length > 4) || (normAnsB.includes(normAnsA) && normAnsA.length > 4);
    
    if (sameAns) {
      // Check question word overlap
      const wordsQB = new Set(normalize(qB.question).split(' ').filter(w => w.length > 3));
      let overlap = 0;
      for (const w of wordsQA) {
        if (wordsQB.has(w)) overlap++;
      }
      if (overlap >= 2) {
        pairs.push({ qA, qB, overlap, sameAns: true });
      }
    }
  }
}

console.log(`Found ${pairs.length} question pairs with matching answer & question keywords:`);
for (const p of pairs) {
  console.log(`\nMatch (overlap: ${p.overlap}):`);
  console.log(`  [${p.qA.categoryId} | ${p.qA.id}] Q: ${p.qA.question}\n    A: ${p.qA.answer}`);
  console.log(`  [${p.qB.categoryId} | ${p.qB.id}] Q: ${p.qB.question}\n    A: ${p.qB.answer}`);
}
