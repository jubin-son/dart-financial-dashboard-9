import { XMLParser } from 'fast-xml-parser';

// 질문과 관련된 기사 제목을 구글 뉴스에서 찾습니다. (본문은 제공되지 않아 제목·언론사·날짜만 사용합니다.)

const MAX_NEWS = 12;

const compact = (text) => text.replace(/[^가-힣A-Za-z0-9]/g, '');

const TOPICS = [
  [/인건비|급여|직원|연봉|퇴직|성과급/, '인건비'],
  [/연구|개발|R&D/i, '연구개발 투자'],
  [/광고|마케팅|판촉|홍보/, '마케팅 비용'],
  [/차입|부채|빚|사채|이자|유동성/, '차입 부채'],
  [/설비|CAPEX|유형자산|공장|증설|투자/i, '투자'],
  [/재고/, '재고'],
  [/배당|주주/, '배당'],
  [/소송|리스크|위험/, '소송 리스크'],
  [/매출|수익|사업부|부문|제품/, '매출'],
  [/비용|원가|판관비|관리비|지출|썼/, '비용'],
];

function cleanName(companyName) {
  return String(companyName || '').replace(/주식회사|유한회사|\(주\)|㈜|["\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

async function search(query) {
  const url = new URL('https://news.google.com/rss/search');
  Object.entries({ q: query, hl: 'ko', gl: 'KR', ceid: 'KR:ko' }).forEach(([key, value]) => url.searchParams.set(key, value));
  const response = await fetch(url, {
    signal: AbortSignal.timeout(6000),
    headers: { 'User-Agent': 'Mozilla/5.0' },
    next: { revalidate: 3600 },
  });
  if (!response.ok) throw new Error(`뉴스 검색 실패 (${response.status})`);
  const items = new XMLParser({ ignoreAttributes: false }).parse(await response.text())?.rss?.channel?.item || [];
  return (Array.isArray(items) ? items : [items]).map((item) => {
    const source = String(item.source?.['#text'] || item.source || '');
    const title = String(item.title || '').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
    const date = new Date(item.pubDate);
    return {
      title: source && title.endsWith(` - ${source}`) ? title.slice(0, -(source.length + 3)) : title,
      source,
      url: String(item.link || ''),
      date: Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10),
    };
  }).filter((item) => item.title && item.url.startsWith('https://news.google.com/'));
}

export async function findNews({ companyName, question, year }) {
  const name = cleanName(companyName);
  if (!name || name === 'PDF 업로드 기업' || name === '이 기업') return [];

  // 실적을 다룬 기사가 나오는 이듬해 상반기까지를 찾습니다. 최근 상황을 물으면 기간을 제한하지 않습니다.
  const recent = /최근|요즘|지금|현재|오늘|앞으로|전망/.test(question);
  const period = !recent && /^\d{4}$/.test(String(year)) ? ` after:${year}-01-01 before:${Number(year) + 1}-07-01` : '';
  const topic = TOPICS.find(([pattern]) => pattern.test(question))?.[1];
  const queries = [topic && `"${name}" ${topic}${period}`, `"${name}" 실적${period}`].filter(Boolean);

  const results = (await Promise.allSettled(queries.map(search))).map((result) => result.value || []);
  const seen = new Set();
  const news = [];
  const share = Math.ceil(MAX_NEWS / queries.length);
  for (const list of results) {
    let count = 0;
    for (const item of list) {
      const key = compact(item.title).slice(0, 30);
      if (count >= share || seen.has(key)) continue;
      seen.add(key);
      news.push(item);
      count += 1;
    }
  }
  return news;
}

// 답변이 실제로 인용한 기사만 남기고 1번부터 다시 번호를 붙입니다.
export function citedNews(answer, news) {
  const order = [];
  const text = answer.replace(/\[뉴스\s*([\d,\s뉴스]+)\]/g, (_, numbers) => (
    (numbers.match(/\d+/g) || []).map(Number).filter((number) => news[number - 1]).map((number) => {
      if (!order.includes(number)) order.push(number);
      return `[뉴스 ${order.indexOf(number) + 1}]`;
    }).join('')
  ));
  // AI가 번호를 빠뜨려도 제목을 옮겨 쓰거나 "(연합뉴스, 2026-08-06)"처럼 적은 기사는 출처로 보여줍니다.
  const plain = compact(text);
  news.forEach((item, index) => {
    const title = compact(item.title).slice(0, 14);
    const byTitle = title.length >= 10 && plain.includes(title);
    const bySource = item.source && item.date && text.includes(`${item.source}, ${item.date}`);
    if ((byTitle || bySource) && !order.includes(index + 1)) order.push(index + 1);
  });
  return { text, news: order.map((number) => news[number - 1]) };
}
