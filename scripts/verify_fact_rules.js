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

// Find questions across all categories that test the same fact
// We will manually curate and verify the semantic fact clusters
const factRules = [
  {
    factId: 'fact-baghdad-capital-iraq',
    matches: q => (q.answer.includes('بغداد') && (q.question.includes('عاصمة') || q.question.includes('كرخ ورصافة')) && !q.question.includes('مكتبات') && !q.question.includes('المغول'))
  },
  {
    factId: 'fact-ishtar-gate-babylon',
    matches: q => (q.answer.includes('عشتار') || q.question.includes('عشتار') || (q.question.includes('بوابة') && q.question.includes('نبوخذ نصر') && q.question.includes('بابل')))
  },
  {
    factId: 'fact-hammurabi-code-stele',
    matches: q => (q.answer.includes('حمورابي') && (q.question.includes('مسلة') || q.question.includes('282')))
  },
  {
    factId: 'fact-siffin-battle-37ah',
    matches: q => (q.answer.includes('صفين') && q.question.includes('معاوية'))
  },
  {
    factId: 'fact-najaf-ali-shrine',
    matches: q => (q.answer.includes('النجف') && q.question.includes('مرقد') && (q.question.includes('أمير المؤمنين') || q.question.includes('علي بن أبي طالب') || q.question.includes('علي (ع)')))
  },
  {
    factId: 'fact-mars-red-planet',
    matches: q => (q.answer.includes('المريخ') && (q.question.includes('الكوكب الأحمر') || q.question.includes('أحمر')))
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
    matches: q => (normalize(q.answer).startsWith('الضوء') && (q.question.includes('يدخل الماء ولا يبتل') || q.question.includes('يملأ الغرفة') || q.question.includes('يخترق الزجاج')))
  },
  {
    factId: 'fact-riddle-clock-watch',
    matches: q => (q.answer.includes('الساعة') && (q.question.includes('ينبض بلا قلب') || q.question.includes('وجه واحد وذراعان')))
  },
  {
    factId: 'fact-tigris-euphrates-meeting-qurna',
    matches: q => (q.answer.includes('القرنة') && q.question.includes('دجلة والفرات') && q.question.includes('شط العرب'))
  },
  {
    factId: 'fact-gilgamesh-epic-uruk',
    matches: q => (q.answer.includes('جلجامش') && (q.question.includes('ملحمة') || q.question.includes('إنكيدو') || q.question.includes('أوروك')))
  },
  {
    factId: 'fact-ziggurat-ur-urnammu',
    matches: q => (q.answer.includes('زقورة أور') || (q.question.includes('زقورة') && q.question.includes('أور نمو')))
  },
  {
    factId: 'fact-samarra-malwiya-minaret',
    matches: q => ((q.answer.includes('الملوية') || q.question.includes('الملوية')) && (q.question.includes('سامراء') || q.question.includes('المتوكل')))
  },
  {
    factId: 'fact-iraq-provinces-count-18',
    matches: q => (q.answer.includes('18') && q.question.includes('المحافظات') && q.question.includes('العراق'))
  },
  {
    factId: 'fact-yasin-alrumaithi-ya-hussein-bidhmayirna',
    matches: q => (q.question.includes('يا حسين بضمايرنا') || (q.answer.includes('ياسين الرميثي') && q.question.includes('بضمايرنا')))
  },
  {
    factId: 'fact-hamza-al-saghir-ah-ya-zaynab',
    matches: q => (q.question.includes('آه يا زينب') && (q.question.includes('حمزة الصغير') || q.answer.includes('حمزة الصغير')))
  },
  {
    factId: 'fact-basim-tzooroni-muhanna',
    matches: q => (q.question.includes('تزوروني') && (q.question.includes('باسم') || q.answer.includes('باسم')))
  },
  {
    factId: 'fact-basra-gulf-cup-25',
    matches: q => ((q.question.includes('خليجي 25') || q.answer.includes('خليجي 25')) && q.question.includes('البصرة'))
  },
  {
    factId: 'fact-younis-mahmoud-asia-2007-goal',
    matches: q => (q.answer.includes('يونس محمود') && q.question.includes('2007') && q.question.includes('الهدف'))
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

let matchCount = 0;
const matchedQIds = new Set();

for (const rule of factRules) {
  const matched = allQuestions.filter(q => rule.matches(q));
  if (matched.length > 0) {
    matchCount += matched.length;
    console.log(`\nRule: ${rule.factId} matched ${matched.length} questions:`);
    for (const q of matched) {
      matchedQIds.add(q.id);
      console.log(`  [${q.categoryId} | ${q.id}] Q: ${q.question.substring(0, 80)}...`);
    }
  }
}

console.log(`\nTotal questions matched by shared fact rules: ${matchCount}`);
