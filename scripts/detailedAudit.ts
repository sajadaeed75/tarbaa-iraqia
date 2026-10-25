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

export interface DefectItem {
  file: string;
  id: string;
  subtopic: string;
  points: number;
  question: string;
  answer: string;
  explanation?: string;
  reasons: string[];
}

const defects: DefectItem[] = [];

for (const file of files) {
  const content = fs.readFileSync(path.join(categoriesDir, file), 'utf-8');
  const idx = content.indexOf('= [');
  const arrStart = content.indexOf('[', idx);
  const arrEnd = content.lastIndexOf(']') + 1;
  const list: Question[] = JSON.parse(content.substring(arrStart, arrEnd));

  for (const q of list) {
    const qText = q.question.trim();
    const aText = q.answer.trim();
    const reasons: string[] = [];

    // 1. Truncated sentence before question mark
    if (/\b(التي|الذي|الذين|اللواتي|اللتان|اللذان|في|من|على|إلى|مع|عن|بواسطة|خلال|عند|لدى|نحو)\s*؟$/u.test(qText)) {
      reasons.push('نهاية السؤال مبتورة بكلمة موصولة أو حرف جر قبل ؟');
    }

    // 2. Distorted grammar in question
    if (/(ما هو يبلغ|ما هي يبلغ|كم هو يبلغ|ما هو الذي يسمى|ما هي عاصمة الذي|المتشكل التقاء|ما هو كان|في أي اسم|ما هو هما|ما هو العباره|ما هو الميزه|ما هو الاله|ما هو مراتب|من هو الثابت)/iu.test(qText)) {
      reasons.push('صياغة ركيكة أو غير سليمة نحوياً في بداية السؤال');
    }

    // 3. Question ends with unfinished fragment
    if (/(التي\s*\?|الذي\s*\?|التي\s*؟|الذي\s*؟)/u.test(qText)) {
      reasons.push('السؤال ينتهي بـ التي/الذي دون إتمام المعنى');
    }

    // 4. Broken answer or obvious placeholder / topic title instead of actual answer
    if (aText.length > 35 && !aText.includes('(') && !aText.includes('أو')) {
      // Possible long description as answer
      reasons.push('الإجابة طويلة ومفصلة بشكل يشبه الشرح');
    }

    // 5. Question asks for count/quantity ("كم عدد", "كم يوما", "كم سنة", "كم هدفا", "كم لاعبا") but answer is not a number
    if (/^كم\s+(عدد|يوماً|يوم|سنة|عام|شهراً|شهر|مرة|ساعة|كيلومتر|متر|هدفاً|هدف|بطولة|دولة|محافظة|نجم|لاعباً|لاعب|ألف|مليون)/iu.test(qText) || /كم هو عدد/iu.test(qText)) {
      const hasNumber = /\d/.test(aText) || /(واحد|اثنان|اثنين|ثلاث|أربع|خمس|ست|سبع|ثمان|تسع|عشر|عشرين|ثلاثين|أربعين|خمسين|ستين|سبعين|ثمانين|تسعين|مئة|مائة|ألف|مليون|مليار|جميع)/iu.test(aText);
      if (!hasNumber) {
        reasons.push('السؤال يطلب عدداً/إحصاءً والإجابة لا تحتوي على عدد');
      }
    }

    // 6. Question asks for year/date ("في أي عام", "في أي سنة", "في عام كم") but answer has no year
    if (/(في أي عام|في أي سنة|في عام كم|في أي قرن|سنة كم)/iu.test(qText)) {
      const hasYear = /\d{2,4}/.test(aText) || /(قبل الميلاد|هـ|م|ميلادي|هجري|القرن)/iu.test(aText);
      if (!hasYear) {
        reasons.push('السؤال يطلب عاماً/تاريخاً والإجابة خالية من التاريخ');
      }
    }

    // 7. Question asks for length/distance but answer has no measurement
    if (/(كم يبلغ طول|ما هو يبلغ طول|كم طول|كم يبلغ مساحة|كم مساحة|كم يبلغ ارتفاع|كم ارتفاع)/iu.test(qText)) {
      const hasMeasurement = /\d/.test(aText) || /(كيلومتر|متر|سم|ميل|قدم|ذراع|فرسخ)/iu.test(aText);
      if (!hasMeasurement) {
        reasons.push('السؤال يطلب قياساً/طولاً والإجابة لا تحتوي على وحدة قياس أو رقم');
      }
    }

    // 8. Answer ends with incomplete particle like "او" or "الي"
    if (/\s(او|الي|و)\s*$/u.test(aText)) {
      reasons.push('الإجابة تنتهي بحرف عطف أو حرف جر معلق دون تتمة');
    }

    // 9. Words with common ta marbuta typos in answer or question
    if (/\b(دجله|البصره|الكوفه|القاهره|المدينه|المملكه|العربيه|العراقيه|الجمهوريه|الحضاره|المعركه|النخله|الشجره|المباركه)\b/u.test(qText) || /\b(دجله|البصره|الكوفه|القاهره|المدينه|المملكه|العربيه|العراقيه|الجمهوريه|الحضاره|المعركه|النخله|الشجره|المباركه)\b/u.test(aText)) {
      reasons.push('خطأ إملائي في كتابة التاء المربوطة كهاء');
    }

    if (reasons.length > 0) {
      defects.push({
        file,
        id: q.id,
        subtopic: q.subtopic,
        points: q.points,
        question: qText,
        answer: aText,
        explanation: q.explanation,
        reasons
      });
    }
  }
}

console.log(`Scan completed. Total defects flagged: ${defects.length}`);
fs.writeFileSync(path.join(__dirname, '../all_defects.json'), JSON.stringify(defects, null, 2));

const byFile: Record<string, number> = {};
for (const d of defects) {
  byFile[d.file] = (byFile[d.file] || 0) + 1;
}
console.log('Defects count by file:', JSON.stringify(byFile, null, 2));
