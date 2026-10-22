import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const categoriesDir = path.resolve(__dirname, '../src/data/categories');

// Semantic Fact Rules that map questions testing the same underlying fact to a shared unified factId
const sharedFactRules = [
  {
    factId: 'fact-baghdad-capital-iraq',
    matches: q => (q.answer.includes('بغداد') && (q.question.includes('عاصمة') || q.question.includes('كرخ ورصافة')) && !q.question.includes('مكتبات') && !q.question.includes('المغول'))
  },
  {
    factId: 'fact-ishtar-gate-babylon',
    matches: q => ((q.answer.includes('عشتار') || q.question.includes('عشتار')) && (q.question.includes('بوابة') || q.question.includes('نبوخذ نصر') || q.question.includes('بيرغامون')))
  },
  {
    factId: 'fact-hammurabi-code-stele',
    matches: q => (q.answer.includes('حمورابي') && (q.question.includes('مسلة') || q.question.includes('282') || q.question.includes('الديوريت')))
  },
  {
    factId: 'fact-siffin-battle-37ah',
    matches: q => (q.answer.includes('صفين') && (q.question.includes('معاوية') || q.question.includes('37 هـ')))
  },
  {
    factId: 'fact-najaf-ali-shrine',
    matches: q => (q.answer.includes('النجف') && q.question.includes('مرقد') && (q.question.includes('أمير المؤمنين') || q.question.includes('علي بن أبي طالب') || q.question.includes('علي (ع)')))
  },
  {
    factId: 'fact-mars-red-planet',
    matches: q => ((q.answer.includes('المريخ') || q.question.includes('المريخ')) && (q.question.includes('الكوكب الأحمر') || q.question.includes('الرابع بعداً عن الشمس')))
  },
  {
    factId: 'fact-mozart-child-prodigy',
    matches: q => ((q.answer.includes('موزارت') || q.answer.includes('Mozart')) && q.question.includes('الخامسة'))
  },
  {
    factId: 'fact-napoleon-bonaparte-waterloo-helena',
    matches: q => (q.answer.includes('نابليون') && (q.question.includes('واترلو') || q.question.includes('هيلانة')))
  },
  {
    factId: 'fact-mutanabbi-kufa-killed-by-poem',
    matches: q => (q.answer.includes('المتنبي') && q.question.includes('الخيل والليل والبيداء'))
  },
  {
    factId: 'fact-tarafa-muallaqa-ghulam-qatil',
    matches: q => (q.answer.includes('طرفة') && q.question.includes('لخولة أطلال'))
  },
  {
    factId: 'fact-umm-kulthum-kawkab-sharq',
    matches: q => (q.answer.includes('أم كلثوم') && (q.question.includes('سيدة الغناء') || q.question.includes('كوكب الشرق')))
  },
  {
    factId: 'fact-jorjina-rhythm-10-8',
    matches: q => ((q.answer.includes('جورجينا') || q.answer.includes('jorjina')) && q.question.includes('10/8'))
  },
  {
    factId: 'fact-riddle-needle-eye',
    matches: q => (q.answer.includes('إبرة') && (q.question.includes('يكسو الناس') || q.question.includes('عيناً واحدة')))
  },
  {
    factId: 'fact-riddle-light-sun',
    matches: q => ((q.answer.includes('الضوء') || q.answer.includes('النور')) && (q.question.includes('يدخل الماء ولا يبتل') || q.question.includes('يملأ الغرفة') || q.question.includes('يخترق الزجاج')))
  },
  {
    factId: 'fact-riddle-clock-watch',
    matches: q => (q.answer.includes('الساعة') && (q.question.includes('ينبض بلا قلب') || q.question.includes('وجه واحد وذراعان')))
  },
  {
    factId: 'fact-ziggurat-ur-dhi-qar',
    matches: q => ((q.answer.includes('زقورة') || q.question.includes('الزقورة')) && (q.question.includes('ذي قار') || q.question.includes('الناصرية') || q.question.includes('أور نمو')))
  },
  {
    factId: 'fact-nazem-al-ghazali-talaa-min-beit-abooha',
    matches: q => ((q.question.includes('طالعة من بيت أبوها') || q.subtopic.includes('طالعة من بيت أبوها')) && (q.answer.includes('ناظم الغزالي') || q.question.includes('ناظم الغزالي')))
  },
  {
    factId: 'fact-kadim-al-sahir-ebrat-al-shat',
    matches: q => ((q.question.includes('عبرت الشط') || q.subtopic.includes('عبرت الشط')) && (q.answer.includes('كاظم الساهر') || q.question.includes('كاظم الساهر') || q.answer.includes('عبرت الشط')))
  }
];

const files = fs.readdirSync(categoriesDir).filter(f => f.endsWith('.ts'));

let totalUpdated = 0;
let sharedFactsCount = 0;
const sharedFactUsage = {};

for (const file of files) {
  const filePath = path.join(categoriesDir, file);
  const content = fs.readFileSync(filePath, 'utf8');
  
  const match = content.match(/export const (\w+): Question\[\] = (\[[\s\S]*\]);/);
  if (!match) {
    throw new Error(`Could not parse JSON array from ${file}`);
  }
  
  const varName = match[1];
  const questions = JSON.parse(match[2]);
  
  for (const q of questions) {
    // Check if question matches any shared fact rule
    let assignedFactId = null;
    for (const rule of sharedFactRules) {
      if (rule.matches(q)) {
        assignedFactId = rule.factId;
        sharedFactUsage[assignedFactId] = (sharedFactUsage[assignedFactId] || 0) + 1;
        sharedFactsCount++;
        break;
      }
    }
    
    // If not in a shared fact cluster, assign a canonical individual factId based on question id
    if (!assignedFactId) {
      assignedFactId = `fact-${q.id}`;
    }
    
    q.factId = assignedFactId;
    totalUpdated++;
  }
  
  // Write updated content back preserving TypeScript declaration
  const newContent = `import { Question } from '../../types/game';\n\nexport const ${varName}: Question[] = ${JSON.stringify(questions, null, 2)};\n`;
  fs.writeFileSync(filePath, newContent, 'utf8');
  console.log(`Updated ${file} (${questions.length} questions) with factIds.`);
}

console.log(`\nSuccessfully applied factId to all ${totalUpdated} questions across ${files.length} categories.`);
console.log(`Shared fact instances linked: ${sharedFactsCount}`);
console.log('Shared facts usage summary:', sharedFactUsage);
