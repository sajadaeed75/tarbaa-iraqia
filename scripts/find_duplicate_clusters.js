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

// Find pairs that test the same fact
// We look at:
// 1. Identical or near-identical normalized answer AND topic overlap
// 2. High semantic overlap in question
const duplicateClusters = [];

const processed = new Set();

for (let i = 0; i < allQuestions.length; i++) {
  if (processed.has(allQuestions[i].id)) continue;
  const qA = allQuestions[i];
  const cluster = [qA];
  
  const normAnsA = normalize(qA.answer);
  const wordsQA = new Set(normalize(qA.question).split(' ').filter(w => w.length > 2));
  
  for (let j = i + 1; j < allQuestions.length; j++) {
    const qB = allQuestions[j];
    if (processed.has(qB.id)) continue;
    const normAnsB = normalize(qB.answer);
    
    // Check if answers are equivalent
    const exactAns = normAnsA === normAnsB;
    const ansSub = (normAnsA.length > 4 && normAnsB.includes(normAnsA)) || (normAnsB.length > 4 && normAnsA.includes(normAnsB));
    
    if (exactAns || ansSub) {
      // Must NOT be trivial answers like "نعم", "صح", "خطأ", "لا", numbers like "2" or "6" unless question is about the same fact
      const isTrivial = ['صح', 'خطا', 'نعم', 'لا', '2', '6', '3', '4', '5'].includes(normAnsA);
      
      const wordsQB = new Set(normalize(qB.question).split(' ').filter(w => w.length > 2));
      let overlap = 0;
      for (const w of wordsQA) {
        if (wordsQB.has(w)) overlap++;
      }
      
      // If trivial, require high question overlap (> 4)
      if (isTrivial) {
        if (overlap >= 5) {
          cluster.push(qB);
          processed.add(qB.id);
        }
      } else {
        // Non-trivial answers: if answers match and subtopic matches or overlap >= 2
        const subtopicA = normalize(qA.subtopic);
        const subtopicB = normalize(qB.subtopic);
        const sameSubtopic = subtopicA && subtopicB && (subtopicA === subtopicB || subtopicA.includes(subtopicB) || subtopicB.includes(subtopicA));
        
        if (sameSubtopic || overlap >= 2) {
          // Extra check: are they testing the same fact?
          // E.g. sports-200-024 (ring with 4 ropes) vs sports-400-020 (Ismail Khalil / Farooq Fleih sport)
          // For boxing: one is the definition of ring, one is an Iraqi champion. They don't test the same fact.
          if (qA.question.includes('إسماعيل خليل') || qB.question.includes('إسماعيل خليل')) {
            continue;
          }
          // Ahmad Radhi 1986 goal vs minute of goal (min 59) -> different facts (one is player, one is minute)
          if (qA.question.includes('بالدقيقة') || qB.question.includes('بالدقيقة')) {
            continue;
          }
          cluster.push(qB);
          processed.add(qB.id);
        }
      }
    }
  }
  
  if (cluster.length > 1) {
    duplicateClusters.push(cluster);
  }
}

console.log(`Identified ${duplicateClusters.length} duplicate fact clusters:`);
for (const c of duplicateClusters) {
  console.log(`\n=== Fact Cluster (${c.length} questions): ===`);
  for (const q of c) {
    console.log(`  [${q.categoryId} | ${q.id}] Sub: "${q.subtopic}" | Ans: "${q.answer}"\n    Q: ${q.question}`);
  }
}
