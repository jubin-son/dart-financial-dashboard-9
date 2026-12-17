// 질문과 관련 있는 공시 원문 부분만 골라 AI에 전달할 분량으로 줄입니다. (서버·브라우저 공용)

const TOPICS = [
  { when: /왜|이유|원인|변한|변화|늘|줄|증가|감소/, terms: ['재무상태 및 영업실적', '사업의 개요'] },
  { when: /비용|수수료|운반|원가|판관비|관리비|지출|썼|쓰였|쓰인|사용처|경비|돈/, terms: ['비용의 성격별', '판매비와관리비', '판매비와 관리비', '판매비와 일반관리비', '영업비용', '종업원급여', '기타비용', '금융비용'] },
  { when: /인건비|급여|직원|임직원|연봉|퇴직/, terms: ['급여', '종업원급여', '퇴직급여', '직원 등 현황', '비용의 성격별'] },
  { when: /연구|개발|R&D/i, terms: ['연구개발', '경상개발비', '경상연구개발비', '무형자산'] },
  { when: /광고|마케팅|판촉|홍보/, terms: ['광고선전비', '판매촉진비', '판매비와관리비'] },
  { when: /매출|수익|사업부|부문|제품|고객/, terms: ['매출 및 수주', '부문', '고객과의 계약', '주요 제품'] },
  { when: /차입|부채|빚|사채|이자|상환|유동성/, terms: ['차입금', '사채', '금융비용', '재무위험관리', '유동성위험'] },
  { when: /투자|설비|CAPEX|유형자산|공장|증설/i, terms: ['유형자산', '원재료 및 생산설비', '현금흐름표', '관계기업'] },
  { when: /현금|배당/, terms: ['현금흐름표', '배당', '이익잉여금'] },
  { when: /재고|매출채권|미수/, terms: ['재고자산', '매출채권'] },
  { when: /소송|우발|보증|위험|리스크/, terms: ['우발', '약정사항', '충당부채', '위험관리'] },
  { when: /세금|법인세/, terms: ['법인세'] },
  { when: /특수관계|계열|자회사|종속/, terms: ['특수관계자', '종속기업', '관계기업'] },
];

const STOPWORDS = new Set(['회사', '기업', '이번', '올해', '작년', '어떻게', '어디에', '무엇', '얼마', '왜', '가장', '많이', '알려줘', '설명해줘', '대해', '관련', '있어', '있는', '이유', '재무제표']);
const PARTICLES = /(으로는|에서는|에서|으로|에게|까지|부터|이랑|하고|은|는|이|가|을|를|의|에|로|와|과|도|만)$/;

function termsOf(question) {
  const topicTerms = TOPICS.filter((topic) => topic.when.test(question)).flatMap((topic) => topic.terms);
  const words = (question.match(/[가-힣A-Za-z&]{2,}/g) || [])
    .map((word) => (word.length > 2 ? word.replace(PARTICLES, '') : word))
    .filter((word) => word.length >= 2 && !STOPWORDS.has(word));
  return [...new Set([...topicTerms, ...words])];
}

// PDF에서는 "비 용 의"처럼 글자가 띄어져 추출되기도 해서 공백을 빼고 비교합니다.
const compact = (text) => text.replace(/[\s\u0000-\u001f]+/g, '');
const countOf = (text, term) => text.split(term).length - 1;

// 긴 구간은 줄 경계에서 나눠 관련 있는 부분만 쓸 수 있게 합니다.
function toChunks(section, size) {
  if (section.text.length <= size) return [section];
  const chunks = [];
  let buffer = '';
  for (const rawLine of section.text.split('\n')) {
    for (let i = 0; i < rawLine.length || i === 0; i += size) {
      const line = rawLine.slice(i, i + size);
      if (buffer && buffer.length + line.length > size) {
        chunks.push({ ...section, text: buffer });
        buffer = '';
      }
      buffer += `${buffer ? '\n' : ''}${line}`;
    }
  }
  if (buffer) chunks.push({ ...section, text: buffer });
  return chunks;
}

export function selectExcerpts(question, sections, { budget = 30000, chunkSize = 4000 } = {}) {
  const terms = [...new Set(termsOf(question).map(compact))];
  if (!terms.length) return [];
  const scored = sections
    .flatMap((section) => toChunks(section, chunkSize))
    .map((chunk, order) => {
      const title = compact(chunk.title);
      const text = compact(chunk.text);
      const score = terms.reduce((sum, term) => (
        sum + (title.includes(term) ? 8 : 0) + Math.min(3, Math.log2(1 + countOf(text, term)))
      ), 0);
      return { ...chunk, order, score };
    })
    .filter((chunk) => chunk.score > 0)
    .sort((a, b) => b.score - a.score);
  // 계정 이름이 원문에 한 번만 나올 수도 있어, 뚜렷한 후보가 없으면 조금이라도 관련된 부분을 씁니다.
  const strong = scored.filter((chunk) => chunk.score >= 2);
  const ranked = strong.length ? strong : scored;

  const picked = [];
  const perSection = new Map();
  let used = 0;
  for (const chunk of ranked) {
    // 긴 구간 하나가 분량을 독차지하지 않게 합니다.
    const count = perSection.get(chunk.title) || 0;
    if (count >= 3 || used + chunk.text.length > budget) continue;
    perSection.set(chunk.title, count + 1);
    picked.push(chunk);
    used += chunk.text.length;
    if (picked.length >= 14) break;
  }
  return picked.sort((a, b) => a.order - b.order).map(({ title, text }) => ({ title, text }));
}
