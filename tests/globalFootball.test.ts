import test from 'node:test';
import assert from 'node:assert';
import { INITIAL_CATEGORIES } from '../src/data/categories';
import { FOOTBALL_QUESTIONS } from '../src/data/categories/football';

test('global football category metadata integrity', () => {
  const cat = INITIAL_CATEGORIES.find(c => c.id === 'football');
  assert.ok(cat, 'Category football must exist');
  assert.strictEqual(cat.name, 'كرة قدم عالمية', 'Category name must be "كرة قدم عالمية"');
  assert.strictEqual(cat.accessType, 'general', 'Category accessType must be "general"');
  assert.ok(cat.description.includes('كرة القدم في جميع أنحاء العالم'), 'Description must reflect global scope');
});

test('global football question diversity and comprehensive scope', () => {
  assert.strictEqual(FOOTBALL_QUESTIONS.length, 160, 'Should have exactly 160 questions');

  // Verify points distribution across standard tiers
  const pointsCounts: Record<number, number> = {};
  FOOTBALL_QUESTIONS.forEach(q => {
    pointsCounts[q.points] = (pointsCounts[q.points] || 0) + 1;
    assert.strictEqual(q.categoryId, 'football');
    assert.ok(q.question.endsWith('؟'), `Question must end with Arabic question mark: ${q.id}`);
    assert.ok(!q.question.includes('?'), `Question must not have ASCII mark: ${q.id}`);
    assert.ok(q.answer.length > 0, `Answer must not be empty: ${q.id}`);
  });

  assert.strictEqual(pointsCounts[100], 36);
  assert.strictEqual(pointsCounts[200], 16);
  assert.strictEqual(pointsCounts[400], 23);
  assert.strictEqual(pointsCounts[600], 44);
  assert.strictEqual(pointsCounts[1000], 41);

  const allText = FOOTBALL_QUESTIONS.map(q => `${q.question} ${q.answer} ${q.subtopic} ${q.explanation}`).join(' ');

  // 1. World clubs & continental championships
  assert.ok(allText.includes('ريال مدريد'), 'Should cover Real Madrid');
  assert.ok(allText.includes('برشلونة'), 'Should cover Barcelona');
  assert.ok(allText.includes('بايرن ميونخ'), 'Should cover Bayern Munich');
  assert.ok(allText.includes('ليفربول'), 'Should cover Liverpool');
  assert.ok(allText.includes('مانشستر يونايتد'), 'Should cover Manchester United');
  assert.ok(allText.includes('ميلان'), 'Should cover AC Milan');
  assert.ok(allText.includes('إنتر'), 'Should cover Inter');
  assert.ok(allText.includes('بوكا جونيورز'), 'Should cover Boca Juniors');
  assert.ok(allText.includes('سانتوس'), 'Should cover Santos');
  assert.ok(allText.includes('الهلال'), 'Should cover Al Hilal');
  assert.ok(allText.includes('الأهلي'), 'Should cover Al Ahly');

  // 2. International tournaments and World Cups
  assert.ok(allText.includes('كأس العالم'), 'Should cover World Cup');
  assert.ok(allText.includes('دوري أبطال أوروبا'), 'Should cover Champions League');
  assert.ok(allText.includes('كوبا ليبرتادوريس'), 'Should cover Copa Libertadores');
  assert.ok(allText.includes('أمم إفريقيا'), 'Should cover AFCON');
  assert.ok(allText.includes('كأس أمم آسيا') || allText.includes('كأس آسيا'), 'Should cover Asian Cup');
  assert.ok(allText.includes('اليورو') || allText.includes('أمم أوروبا'), 'Should cover Euro');

  // 3. Iconic players (past and present)
  assert.ok(allText.includes('بيليه'), 'Should cover Pelé');
  assert.ok(allText.includes('مارادونا'), 'Should cover Maradona');
  assert.ok(allText.includes('ميسي'), 'Should cover Messi');
  assert.ok(allText.includes('كريستيانو رونالدو'), 'Should cover Cristiano Ronaldo');
  assert.ok(allText.includes('زيدان'), 'Should cover Zidane');
  assert.ok(allText.includes('كرويف'), 'Should cover Cruyff');
  assert.ok(allText.includes('مبابي'), 'Should cover Mbappé');
  assert.ok(allText.includes('هالاند'), 'Should cover Haaland');
  assert.ok(allText.includes('مالديني'), 'Should cover Maldini');

  // 4. Managers & tactics
  assert.ok(allText.includes('أليكس فيرجسون') || allText.includes('فيرجسون'), 'Should cover Ferguson');
  assert.ok(allText.includes('أنشيلوتي'), 'Should cover Ancelotti');
  assert.ok(allText.includes('غوارديولا'), 'Should cover Guardiola');
  assert.ok(allText.includes('مورينيو'), 'Should cover Mourinho');

  // 5. Women's football
  assert.ok(allText.includes('للسيدات'), 'Should cover Women\'s football');
  assert.ok(allText.includes('مارتا'), 'Should cover Marta');
  assert.ok(allText.includes('بوتياس') || allText.includes('بونماتي'), 'Should cover Putellas/Bonmatí');

  // 6. Balanced Iraqi & Arab football
  assert.ok(allText.includes('يونس محمود'), 'Should cover Younis Mahmoud');
  assert.ok(allText.includes('أحمد راضي'), 'Should cover Ahmed Radhi');
  assert.ok(allText.includes('المغرب'), 'Should cover Morocco 2022');
  assert.ok(allText.includes('محمد صلاح'), 'Should cover Mohamed Salah');
  assert.ok(allText.includes('محرز') || allText.includes('ماجر'), 'Should cover Algerian icons');
});
