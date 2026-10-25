import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const categoriesDir = path.join(__dirname, '../src/data/categories');
const files = fs.readdirSync(categoriesDir).filter(f => f.endsWith('.ts'));

interface Question {
  id: string;
  categoryId: string;
  subtopic: string;
  points: number;
  difficulty: string;
  question: string;
  answer: string;
  explanation?: string;
  reference?: string;
  normalizedSignature?: string;
  factId?: string;
}

interface Issue {
  file: string;
  id: string;
  points: number;
  type: string;
  question: string;
  answer: string;
  detail: string;
}

const issues: Issue[] = [];
let totalQuestions = 0;

for (const file of files) {
  const content = fs.readFileSync(path.join(categoriesDir, file), 'utf-8');
  const idx = content.indexOf('= [');
  const arrStart = content.indexOf('[', idx);
  const arrEnd = content.lastIndexOf(']') + 1;
  const list: Question[] = JSON.parse(content.substring(arrStart, arrEnd));
  totalQuestions += list.length;

  for (const q of list) {
    const qText = q.question.trim();
    const aText = q.answer.trim();

    // 1. Incomplete / truncated question ending with relative pronoun or preposition before ؟
    if (/(التي|الذي|الذين|اللواتي|اللتان|اللذان|في|من|على|إلى|مع|عن|بواسطة|خلال|عند|لدى|نحو)\s*؟$/u.test(qText)) {
      issues.push({
        file,
        id: q.id,
        points: q.points,
        type: 'TRUNCATED_QUESTION',
        question: qText,
        answer: aText,
        detail: 'نهاية السؤال مبتورة بحرف جر أو اسم موصول قبل علامة الاستفهام'
      });
    }

    // 2. Syntactic defects
    if (/(ما هو يبلغ|ما هي يبلغ|كم هو يبلغ|ما هو الذي يسمى|ما هي عاصمة الذي|المتشكل التقاء|ما هو كان)/iu.test(qText)) {
      issues.push({
        file,
        id: q.id,
        points: q.points,
        type: 'DISTORTED_PHRASE',
        question: qText,
        answer: aText,
        detail: 'تركيب ركيك أو غير سليم نحوياً'
      });
    }

    // 3. Asking for Year ("في أي عام" / "في أي سنة") but answer does not contain a year
    if (/(في أي عام|في أي سنة|في عام كم|في أي قرن|سنة كم)/iu.test(qText)) {
      const hasYear = /\d{2,4}/.test(aText) || /(قبل الميلاد|هـ|م|ميلادي|هجري|القرن)/iu.test(aText);
      if (!hasYear) {
        issues.push({
          file,
          id: q.id,
          points: q.points,
          type: 'YEAR_MISMATCH',
          question: qText,
          answer: aText,
          detail: 'السؤال يطلب عاماً/تاريخاً والإجابة لا تتضمن سنة أو تاريخاً'
        });
      }
    }

    // 4. Asking for Quantity ("كم عدد" / "كم يوماً" / "كم سنة" / "كم هدفاً" / "كم لاعباً") but answer does not contain number
    if (/^كم\s+(عدد|يوماً|يوم|سنة|عام|شهراً|شهر|مرة|ساعة|كيلومتر|متر|هدفاً|هدف|بطولة|دولة|محافظة|نجم|لاعباً|لاعب|ألف|مليون)/iu.test(qText) || /كم هو عدد/iu.test(qText)) {
      const hasNumber = /\d/.test(aText) || /(واحد|اثنان|اثنين|ثلاث|أربع|خمس|ست|سبع|ثمان|تسع|عشر|عشرين|ثلاثين|أربعين|خمسين|ستين|سبعين|ثمانين|تسعين|مئة|مائة|ألف|مليون|مليار|جميع)/iu.test(aText);
      if (!hasNumber) {
        issues.push({
          file,
          id: q.id,
          points: q.points,
          type: 'COUNT_MISMATCH',
          question: qText,
          answer: aText,
          detail: 'السؤال يطلب عدداً وإحصاءً والإجابة نص وصفي أو اسم دون عدد'
        });
      }
    }

    // 5. Inverted questions where answer looks like a title/topic rather than specific answer
    if (qText.startsWith('ما هي') || qText.startsWith('ما هو') || qText.startsWith('ما اسم')) {
      // Check if explanation contains the real answer and current answer is just category title
      if (aText.length > 50) {
        issues.push({
          file,
          id: q.id,
          points: q.points,
          type: 'LONG_ANSWER',
          question: qText,
          answer: aText,
          detail: 'الإجابة طويلة جداً وتصلح كشرح أكثر من كونها إجابة موجزة'
        });
      }
    }
  }
}

console.log(`Total questions scanned: ${totalQuestions}`);
console.log(`Total detected structural/editorial issues: ${issues.length}`);
const counts: Record<string, number> = {};
for (const iss of issues) {
  counts[iss.type] = (counts[iss.type] || 0) + 1;
}
console.log('Issues by category:', JSON.stringify(counts, null, 2));

fs.writeFileSync(path.join(__dirname, '../audit_issues_deep.json'), JSON.stringify(issues, null, 2));
