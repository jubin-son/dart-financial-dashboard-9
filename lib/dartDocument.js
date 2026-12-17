import AdmZip from 'adm-zip';

// DART 공시 원문(XML)을 내려받아 목차·주석 단위로 나눕니다. 서버에서만 사용합니다.

const MAX_CACHE = 4;
const cache = new Map();

const decodeEntities = (text) => text
  .replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'")
  .replace(/&amp;(cr;)?/g, (_, cr) => (cr ? ' ' : '&'));

const inlineText = (xml) => decodeEntities(xml.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// 표는 "항목 | 금액 | 금액" 형태의 줄로, 나머지는 문단 단위 줄로 바꿉니다.
export function xmlToText(xml) {
  const withRows = xml.replace(/<TR[\s>][\s\S]*?<\/TR>/g, (row) => {
    const cells = [...row.matchAll(/<(T[DEHU])(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)].map((m) => inlineText(m[2]));
    return `\n${cells.filter(Boolean).join(' | ').replace(/</g, '&lt;').replace(/>/g, '&gt;')}\n`;
  });
  return decodeEntities(
    withRows.replace(/<\/?(P|TABLE|TITLE|SECTION-\d|LIBRARY|PGBRK)(\s[^>]*)?\/?>/g, '\n').replace(/<[^>]+>/g, ' '),
  )
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

// 주석이 하나의 긴 목차로만 제출된 보고서는 "21. 비용의 성격별 분류" 같은 번호 제목으로 다시 나눕니다.
// 제목 뒤에 본문이 바로 붙은 경우가 있어 본문이 시작되는 표현 앞에서 제목을 자릅니다.
const BODY_START = /\(\d+\)|\(단위|[:：]|\s*(당기|당반기|당분기|전기|당사|연결회사|지배기업|보고기간|회사는|연결실체)/;

function splitByNumberedHeading(title, text, scope) {
  const sections = [{ title, scope, lines: [] }];
  let lastNumber = 0;
  for (const line of text.split('\n')) {
    const match = line.match(/^(\d{1,2})\s*\.\s*([가-힣][^|]*)$/);
    const number = match ? Number(match[1]) : 0;
    const name = match ? match[2].split(BODY_START)[0].trim() : '';
    if (name.length >= 2 && name.length <= 40 && number > lastNumber && number <= lastNumber + 3 && !/다\.?$/.test(name)) {
      lastNumber = number;
      sections.push({ title: `${number}. ${name}`, scope, lines: [] });
      const rest = match[2].slice(name.length).replace(/^\s*[:：]\s*/, '').trim();
      if (rest) sections.at(-1).lines.push(rest);
    } else {
      sections.at(-1).lines.push(line);
    }
  }
  return sections
    .map(({ lines, ...rest }) => ({ ...rest, text: lines.join('\n') }))
    .filter((section) => section.text);
}

export function parseSections(xml) {
  const sections = [];
  let scope = null;
  for (const part of xml.split(/(?=<TITLE[\s>])/)) {
    const titleMatch = part.match(/^<TITLE[^>]*>([\s\S]*?)<\/TITLE>/);
    if (!titleMatch) continue;
    const title = inlineText(titleMatch[1]);
    if (/^([IVX]+|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ])\s*\./.test(title)) scope = null;
    // "2. 재무제표 작성기준" 같은 주석 제목과 구분하려고 목차 제목 전체가 일치할 때만 구간을 바꿉니다.
    if (/^\d+\.\s*연결\s*재무제표(\s*주석)?$/.test(title)) scope = 'CFS';
    else if (/^\d+\.\s*재무제표(\s*주석)?$/.test(title)) scope = 'OFS';
    else if (/^\d+\.\s*(배당에 관한 사항|증권의 발행|기타 재무에 관한 사항)/.test(title)) scope = null;

    const text = xmlToText(part.slice(titleMatch[0].length));
    if (!text) continue;
    if (/재무제표\s*주석/.test(title)) sections.push(...splitByNumberedHeading(title, text, scope));
    else sections.push({ title: title || sections.at(-1)?.title || '기타', scope, text });
  }
  return sections;
}

function decodeXml(buffer) {
  const head = buffer.subarray(0, 200).toString('latin1');
  return new TextDecoder(/euc-kr|ks_c/i.test(head) ? 'euc-kr' : 'utf-8').decode(buffer);
}

export async function fetchReportSections(apiKey, rceptNo) {
  if (cache.has(rceptNo)) return cache.get(rceptNo);

  const url = new URL('https://opendart.fss.or.kr/api/document.xml');
  url.searchParams.set('crtfc_key', apiKey);
  url.searchParams.set('rcept_no', rceptNo);

  let buffer;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30000), cache: 'no-store' });
    buffer = Buffer.from(await response.arrayBuffer());
  } catch (error) {
    if (error?.name === 'TimeoutError') throw new Error('공시 원문 조회가 30초를 초과했습니다.');
    throw new Error('공시 원문을 내려받지 못했습니다.');
  }
  if (buffer.subarray(0, 2).toString('latin1') !== 'PK') {
    const message = buffer.toString('utf8').match(/<message>([\s\S]*?)<\/message>/)?.[1];
    throw new Error(message ? `공시 원문 조회 실패: ${message}` : '공시 원문을 내려받지 못했습니다.');
  }

  const entries = new AdmZip(buffer).getEntries().filter((entry) => /\.xml$/i.test(entry.entryName));
  const main = entries.find((entry) => entry.entryName.endsWith(`${rceptNo}.xml`)) || entries[0];
  if (!main) throw new Error('공시 원문에 분석할 문서가 없습니다.');

  const sections = parseSections(decodeXml(main.getData()));
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(rceptNo, sections);
  return sections;
}
