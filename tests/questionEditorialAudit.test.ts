import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('question editorial audit - checks linguistic, semantic, and structural integrity across all 18 categories', () => {
  const dir = path.join(__dirname, '../src/data/categories');
  const retiredQuestionFiles = new Set(['iraqi_songs.ts', 'husseini_latmiyat.ts']);
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.ts') && !retiredQuestionFiles.has(f));
  assert.strictEqual(files.length, 18, 'Expected 18 category files');

  let totalQuestions = 0;
  const criticalErrors: string[] = [];

  for (const file of files) {
    const content = fs.readFileSync(path.join(dir, file), 'utf-8');
    const idx = content.indexOf('= [');
    const arrStart = content.indexOf('[', idx);
    const arrEnd = content.lastIndexOf(']') + 1;
    const questions = JSON.parse(content.substring(arrStart, arrEnd));

    totalQuestions += questions.length;

    for (const q of questions) {
      const qText = q.question.trim();
      const aText = q.answer.trim();

      // 1. Mandatory punctuation
      if (!qText.endsWith('؟')) {
        criticalErrors.push(`[${file}:${q.id}] Question must end with Arabic question mark: "${qText}"`);
      }
      if (qText.includes('?')) {
        criticalErrors.push(`[${file}:${q.id}] Contains forbidden ASCII question mark: "${qText}"`);
      }

      // 2. Truncated sentence endings before question mark
      if (/\b(التي|الذي|الذين|اللواتي|اللتان|اللذان|علي الواح)\s*؟$/u.test(qText)) {
        criticalErrors.push(`[${file}:${q.id}] Truncated relative pronoun at end of question: "${qText}"`);
      }
      if (/\b(في|من|على|إلى|مع|عن|بواسطة|خلال|عند|لدى|نحو)\s*؟$/u.test(qText)) {
        criticalErrors.push(`[${file}:${q.id}] Truncated preposition at end of question: "${qText}"`);
      }

      // 3. Distorted machine/awkward phrases
      const distortedRegex = /\b(ما هو [^ا-ي]*يبلغ|ما هي [^ا-ي]*يبلغ|كم هو يبلغ|المتشكل التقاء|ما هو كان|في أي اسم|كم اسم|ما هو منطقه|ما هو المهندس|ما هو العباره|ما هو الميزه|ما هو الاله|ما هو مراتب|من هو الثابت|ما هو هما|كم البيت|كم الناقل|كم لغز|في أي العام|في أي اصل|ما هو محافظه|ما هو جبل)\b/u;
      if (distortedRegex.test(qText)) {
        criticalErrors.push(`[${file}:${q.id}] Contains distorted phrasing: "${qText}"`);
      }

      // 4. Trailing incomplete answers
      if (/\s(او|الي|و)\s*$/u.test(aText)) {
        criticalErrors.push(`[${file}:${q.id}] Answer ends with dangling conjunction: "${aText}"`);
      }

      // 5. Semantic person mismatch: person requested, but answer is treaty/law/event
      if (/^(من هو|من هي|من قائد|من مخترع|من مؤلف|من مخرج|من ممثل)\b/u.test(qText)) {
        if (/^(معاهدة|قانون|مذبحة|ثورة|مستشفى|متحف|الخرائط|الواح|شريعة|مسلسل|فيلم|معاهده)/u.test(aText)) {
          criticalErrors.push(`[${file}:${q.id}] Semantic mismatch (person expected, got entity): Q="${qText}", A="${aText}"`);
        }
      }

      // 6. Points and difficulty sanity
      assert.ok([100, 200, 400, 600, 1000].includes(q.points), `Invalid points in ${q.id}`);
      assert.ok(['very_easy', 'easy', 'medium', 'hard', 'very_hard'].includes(q.difficulty), `Invalid difficulty in ${q.id}`);
    }
  }

  assert.strictEqual(totalQuestions, 2620, 'Expected exactly 2620 questions');
  assert.strictEqual(criticalErrors.length, 0, `Found ${criticalErrors.length} critical editorial errors:\n${criticalErrors.join('\n')}`);
});
