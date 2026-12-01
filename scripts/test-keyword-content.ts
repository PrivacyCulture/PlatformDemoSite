// Keyword-aware content: cleaning a search keyword, matching it to a variant, falling back to the
// page's own words, and what is kept for the visit.
// npx tsx scripts/test-keyword-content.ts
//
// src/lib/site/keyword-content.ts is a byte-for-byte copy of Sorted's src/lib/keyword-content.ts.
// Both repos assert MODULE_SHA256; copy the file across and update both tests — never edit one side.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
	heroFromVariant,
	isSafeKeywordLink,
	keywordConflicts,
	keywordPhrases,
	keywordRecordFromSearch,
	keywordTestUrl,
	KEYWORD_VARIANT_SEEDS,
	matchKeyword,
	nextKeywordRecord,
	normaliseKeywordVariants,
	readKeywordRecord,
	sanitiseKeyword,
	sanitiseUtmValue,
	type KeywordVariant
} from '../src/lib/site/keyword-content.ts';
import { bookingKeywordFromUnknown, keywordRows } from '../src/lib/demo/notification.ts';

let failures = 0;
function check(name: string, cond: boolean, detail = '') {
	console.log(`  ${cond ? '✓' : '✗'} ${name}${cond || !detail ? '' : `\n      ${detail}`}`);
	if (!cond) failures++;
}
function eq(name: string, actual: unknown, expected: unknown) {
	check(name, JSON.stringify(actual) === JSON.stringify(expected), `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const MODULE_SHA256 = '2b3402eed2e9f1bfa1d55d6ecced508b10cfaa9ed2b8e9c16bc8c22df95e83b1';
const sha = createHash('sha256').update(readFileSync(new URL('../src/lib/site/keyword-content.ts', import.meta.url), 'utf8')).digest('hex');
check('keyword-content.ts is the same file Sorted has', sha === MODULE_SHA256, `now ${sha}`);

console.log('Cleaning a keyword');
eq('plus signs are spaces', sanitiseKeyword('data+privacy+platform'), 'data privacy platform');
eq('percent-encoding is decoded', sanitiseKeyword('data%20privacy%20platform'), 'data privacy platform');
eq('encoded twice is decoded once more', sanitiseKeyword('data%2520privacy'), 'data privacy');
eq('lower case, single spaces, trimmed', sanitiseKeyword('  Data   PRIVACY\tPlatform '), 'data privacy platform');
eq('markup is stripped, never kept', sanitiseKeyword('<script>alert(1)</script>'), 'script alert 1 script');
eq('phrase-match quotes fall away', sanitiseKeyword('"data privacy platform"'), 'data privacy platform');
eq('exact-match brackets fall away', sanitiseKeyword('[data privacy platform]'), 'data privacy platform');
eq('broad-match plus marks fall away', sanitiseKeyword('+data +privacy'), 'data privacy');
eq('a hyphen inside a word is kept', sanitiseKeyword('third-party data'), 'third-party data');
eq('a negative-keyword hyphen is not', sanitiseKeyword('privacy -free'), 'privacy free');
eq('accented letters are kept', sanitiseKeyword('Données Personnelles'), 'données personnelles');
eq('a stray % does not throw', sanitiseKeyword('100% privacy'), '100 privacy');
check('capped at 100 characters', sanitiseKeyword('word '.repeat(60)).length <= 100);
check('cut at a word, not inside one', !sanitiseKeyword('word '.repeat(60)).endsWith('wor'));
eq('empty is empty', sanitiseKeyword(''), '');
eq('not a string is empty', sanitiseKeyword(42), '');
eq('only punctuation is empty', sanitiseKeyword('!!!???'), '');
eq('a campaign keeps underscores and dots', sanitiseUtmValue('Brand_Search.UK'), 'brand_search.uk');
eq('a Google campaign id', sanitiseUtmValue('{campaignid}'), 'campaignid');

console.log('Phrases and links');
eq('one phrase a line, cleaned, each once', keywordPhrases('Data Privacy\n\ndata privacy\nprivacy  platform '), ['data privacy', 'privacy platform']);
check('a path is a safe link', isSafeKeywordLink('/demo'));
check('https is a safe link', isSafeKeywordLink('https://example.com/x'));
check('// is not', !isSafeKeywordLink('//evil.example'));
check('javascript: is not', !isSafeKeywordLink('javascript:alert(1)'));
check('http is not', !isSafeKeywordLink('http://example.com'));

console.log('The starter set');
eq('the seeds are already normalised', normaliseKeywordVariants(KEYWORD_VARIANT_SEEDS), KEYWORD_VARIANT_SEEDS);
check('every seed has a phrase and a headline', KEYWORD_VARIANT_SEEDS.every((v) => keywordPhrases(v.exact).length && v.headline));
eq('no seed phrase is listed twice', keywordConflicts(KEYWORD_VARIANT_SEEDS), []);

console.log('Normalising what Sorted serves');
const messy = normaliseKeywordVariants([
	{ label: 'A', exact: 'one', shows: 'everywhere', ctaHref: 'javascript:alert(1)', image: '//x.png' },
	{ label: 'No phrase', headline: 'x' },
	{ label: 'A', contains: 'two' },
	'junk',
	null
]);
eq('an entry with no phrase, and junk, are dropped', messy.map((v) => v.label), ['A', 'A']);
eq('ids are made unique', messy.map((v) => v.id), ['a', 'a-2']);
eq('an unknown "shows" is home and /platform', messy[0].shows, 'home-platform');
eq('an unsafe link and picture are blanked', [messy[0].ctaHref, messy[0].image], ['', '']);
eq('not a list is no variants', normaliseKeywordVariants({}), []);

console.log('Matching');
function v(over: Partial<KeywordVariant>): KeywordVariant {
	return normaliseKeywordVariants([{ label: over.id, shows: 'home-platform', headline: 'H', ...over }])[0];
}
const list = [
	v({ id: 'first', contains: 'privacy' }),
	v({ id: 'second', exact: 'data privacy platform', contains: 'platform' }),
	v({ id: 'home-only', exact: 'home thing', shows: 'home' }),
	v({ id: 'everywhere', exact: 'audit', shows: 'all' })
];
eq('exact beats an earlier contains', matchKeyword('data privacy platform', list, 'home')?.variant.id, 'second');
eq('exact is reported as exact', matchKeyword('data privacy platform', list, 'home')?.matchType, 'exact');
eq('contains: the first variant in the list wins', matchKeyword('cheap privacy platform', list, 'home')?.variant.id, 'first');
eq('contains is reported with its phrase', matchKeyword('cheap privacy platform', list, 'home')?.matchedPattern, 'privacy');
eq('whole words only: "platforms" is not "platform"', matchKeyword('platforms', list, 'home'), null);
eq('whole words only: "app" does not match "apple"', matchKeyword('apple', [v({ id: 'x', contains: 'app' })], 'home'), null);
eq('the keyword is cleaned before matching', matchKeyword('Data+Privacy+Platform', list, 'home')?.variant.id, 'second');
eq('no keyword is no match', matchKeyword('', list, 'home'), null);
eq('no matching phrase is no match', matchKeyword('gdpr training', list, 'home'), null);
eq('a home-only variant is not on /platform', matchKeyword('home thing', list, 'platform'), null);
eq('… but is on the home page', matchKeyword('home thing', list, 'home')?.variant.id, 'home-only');
eq('home and /platform is not on a problem page', matchKeyword('data privacy platform', list, 'problem'), null);
eq('"all" is on a problem page', matchKeyword('audit', list, 'problem')?.variant.id, 'everywhere');
eq('seed: data privacy platform', matchKeyword('data privacy platform', KEYWORD_VARIANT_SEEDS, 'home')?.variant.id, 'data-privacy-platform');
eq('seed: management software', matchKeyword('data privacy management software', KEYWORD_VARIANT_SEEDS, 'home')?.variant.id, 'management-software');
eq('seed: compliance software', matchKeyword('data privacy compliance software', KEYWORD_VARIANT_SEEDS, 'home')?.variant.id, 'compliance-software');
eq('seed: video with PII', matchKeyword('privacy compliance software for video with PII', KEYWORD_VARIANT_SEEDS, 'home')?.variant.id, 'video-pii');
eq('seed: best UK', matchKeyword('best privacy management software UK', KEYWORD_VARIANT_SEEDS, 'home')?.variant.id, 'best-uk');
eq('seed: a contains case', matchKeyword('cheap privacy platform', KEYWORD_VARIANT_SEEDS, 'home')?.variant.id, 'data-privacy-platform');

console.log('What the hero shows');
const own = { headlineLines: ['Own title'], subheadline: 'Own line', ctaLabel: 'Show me', ctaHref: '/platform' };
eq('no match is the page exactly as it is', heroFromVariant(null, own), { ...own, image: '', imageAlt: '', fromVariant: false });
const blank = matchKeyword('x', [v({ id: 'blank', exact: 'x', headline: '' })], 'home');
eq('blank fields keep the page\'s own', heroFromVariant(blank, own).headlineLines, ['Own title']);
eq('… the line too', heroFromVariant(blank, own).subheadline, 'Own line');
const half = matchKeyword('x', [v({ id: 'half', exact: 'x', ctaLabel: 'Go' })], 'home');
eq('a label with no link keeps the page\'s button', [heroFromVariant(half, own).ctaLabel, heroFromVariant(half, own).ctaHref], ['Show me', '/platform']);
const full = matchKeyword('data privacy platform', [
	v({ id: 'full', exact: 'Data Privacy Platform', headline: 'The {keyword}\nfor you', subheadline: 'All about {keyword}.', ctaLabel: 'Book', ctaHref: '/demo', image: '/Images/a.png', imageAlt: 'A' })
], 'home');
const fh = heroFromVariant(full, own);
eq('line breaks are title lines, {keyword} is the phrase as written', fh.headlineLines, ['The Data Privacy Platform', 'for you']);
eq('{keyword} in the line', fh.subheadline, 'All about Data Privacy Platform.');
eq('the button changes with label and link', [fh.ctaLabel, fh.ctaHref], ['Book', '/demo']);
eq('the picture', [fh.image, fh.imageAlt], ['/Images/a.png', 'A']);
const evil = matchKeyword('<b>data privacy platform</b>', [v({ id: 'e', contains: 'data privacy platform', headline: '{keyword}' })], 'home');
eq('{keyword} never carries the visitor\'s own text', heroFromVariant(evil, own).headlineLines, ['data privacy platform']);

console.log('What is kept for the visit');
const now = new Date('2026-12-01T10:00:00Z');
const rec = keywordRecordFromSearch('?utm_source=google&utm_medium=cpc&utm_campaign=123&utm_term=data+privacy+platform&utm_content=abc', now);
eq('an address with utm_term makes a record', rec, {
	term: 'data privacy platform',
	source: 'google',
	medium: 'cpc',
	campaign: '123',
	content: 'abc',
	at: '2026-12-01T10:00:00.000Z'
});
eq('no utm_term, no record', keywordRecordFromSearch('?utm_source=google', now), null);
eq('an empty utm_term, no record', keywordRecordFromSearch('?utm_term=%3C%3E', now), null);
eq('a new utm_term replaces what is kept', nextKeywordRecord(rec, '?utm_term=privacy+software', now)?.term, 'privacy software');
eq('no utm_term keeps what is kept', nextKeywordRecord(rec, '?from=home', now), rec);
eq('nothing kept and nothing new is nothing', nextKeywordRecord(null, '', now), null);
eq('a stored record is read back', readKeywordRecord(JSON.stringify({ ...rec, pages: ['home', 'nowhere'] }))?.pages, ['home']);
eq('a tampered record is cleaned', readKeywordRecord(JSON.stringify({ term: '<img src=x onerror=1>' }))?.term, 'img src x onerror 1');
eq('not JSON is nothing', readKeywordRecord('{oops'), null);
eq('no term is nothing', readKeywordRecord(JSON.stringify({ campaign: 'x' })), null);

console.log('Editing the list');
eq('a phrase under two variants is reported', keywordConflicts([v({ id: 'a', exact: 'x' }), v({ id: 'b', exact: 'X' })]), [{ phrase: 'x', labels: ['a', 'b'] }]);
eq(
	'a test address',
	keywordTestUrl('https://platform.example/', 'data privacy platform'),
	'https://platform.example/?utm_source=google&utm_medium=cpc&utm_campaign=keyword-test&utm_term=data+privacy+platform'
);

console.log('A booking');
eq('a booking keyword is cleaned', bookingKeywordFromUnknown({ term: 'Data+Privacy', campaign: 'Brand_1', variantId: 'Data-Privacy-Platform!', matchedPattern: 'data privacy' }), {
	term: 'data privacy',
	campaign: 'brand_1',
	variantId: 'data-privacy-platform',
	matchedPattern: 'data privacy'
});
eq('no term, no keyword', bookingKeywordFromUnknown({ campaign: 'x' }), null);
eq('not an object, no keyword', bookingKeywordFromUnknown('data privacy'), null);
eq('the email rows', keywordRows({ term: 'data privacy', campaign: '123', variantId: 'x', matchedPattern: 'data privacy' }), [
	['Search keyword', 'data privacy (campaign 123)'],
	['Keyword variant', 'x, matched "data privacy"']
]);
eq('no keyword, no rows', keywordRows(null), []);
eq('a keyword with no variant says so', keywordRows({ term: 'gdpr training', campaign: '', variantId: '', matchedPattern: '' })[1][1], 'None, the page showed its own words');

console.log(failures ? `\n${failures} failed` : '\nAll passed');
process.exit(failures ? 1 : 0);
