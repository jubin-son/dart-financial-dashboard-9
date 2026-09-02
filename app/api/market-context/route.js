import { XMLParser } from 'fast-xml-parser';

export const dynamic = 'force-dynamic';

const safeNumber = (value) => Number.isFinite(Number(value)) ? Number(value) : null;
const signed = (value) => Number.isFinite(value) ? `${value >= 0 ? '+' : ''}${value.toFixed(1)}%` : '비교 불가';

function stripHtml(value = '') {
  return String(value)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeItems(raw) {
  const items = raw?.rss?.channel?.item || [];
  const arr = Array.isArray(items) ? items : [items];
  return arr.slice(0, 12).map((item) => ({
    title: stripHtml(item?.title || ''),
    description: stripHtml(item?.description || ''),
    url: String(item?.link || '').trim(),
    publishedAt: String(item?.pubDate || '').trim(),
    source: typeof item?.source === 'object' ? String(item.source['#text'] || '') : String(item?.source || ''),
  })).filter((x) => x.title && x.url);
}

async function fetchNews(companyName) {
  const query = encodeURIComponent(`${companyName} 실적 업황 시장 수요 가격 투자 원가 환율`);
  const url = `https://news.google.com/rss/search?q=${query}&hl=ko&gl=KR&ceid=KR:ko`;
  const response = await fetch(url, { cache: 'no-store', headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!response.ok) throw new Error(`뉴스 검색 실패 (${response.status})`);
  const xml = await response.text();
  const parser = new XMLParser({ ignoreAttributes: false });
  return normalizeItems(parser.parse(xml));
}

const TOPIC_RULES = [
  { key: 'demand', label: '수요 변화', words: ['수요', '판매', '주문', '출하', '소비', '회복', '부진', '침체', '호조', '성장'] },
  { key: 'price', label: '제품·시장 가격', words: ['가격', '단가', '판가', '인상', '인하', '시세', '메모리 가격', '원자재 가격'] },
  { key: 'ai', label: 'AI·첨단기술 수요', words: ['AI', '인공지능', 'HBM', '데이터센터', '서버', 'GPU', '반도체'] },
  { key: 'fx', label: '환율', words: ['환율', '원화', '달러', '엔화', '외환', '강달러', '약달러'] },
  { key: 'cost', label: '원가·비용', words: ['원가', '비용', '인건비', '물류비', '전력비', '원재료', '마진', '수익성'] },
  { key: 'investment', label: '투자·설비', words: ['투자', 'CAPEX', '설비', '증설', '공장', '라인', '시설투자', 'R&D', '연구개발'] },
  { key: 'export', label: '수출·해외시장', words: ['수출', '해외', '글로벌', '미국', '중국', '유럽', '동남아', '현지'] },
  { key: 'rate', label: '금리·자금조달', words: ['금리', '이자', '차입', '조달', '채권', '유동성'] },
  { key: 'regulation', label: '정책·규제', words: ['정책', '규제', '관세', '보조금', '법안', '정부', '세제'] },
  { key: 'inventory', label: '재고·공급', words: ['재고', '공급', '공급망', '재고조정', '감산', '생산량'] },
];

function extractTopics(sources) {
  const corpus = sources.map((s) => `${s.title} ${s.description || ''}`).join(' ').toLowerCase();
  return TOPIC_RULES.map((rule) => {
    const hits = rule.words.reduce((count, word) => {
      const token = word.toLowerCase();
      return count + (corpus.split(token).length - 1);
    }, 0);
    const examples = sources.filter((s) => rule.words.some((word) => `${s.title} ${s.description || ''}`.toLowerCase().includes(word.toLowerCase()))).slice(0, 3);
    return { ...rule, hits, examples };
  }).filter((topic) => topic.hits > 0).sort((a, b) => b.hits - a.hits).slice(0, 4);
}

function metricNarrative(metrics) {
  const revenueGrowth = safeNumber(metrics?.revenueGrowth);
  const operatingGrowth = safeNumber(metrics?.operatingGrowth);
  const operatingMargin = safeNumber(metrics?.operatingMargin);
  const debtRatio = safeNumber(metrics?.debtRatio);
  const cashConversion = safeNumber(metrics?.cashConversion);

  const lines = [];
  if (revenueGrowth !== null && operatingGrowth !== null) {
    if (revenueGrowth > 0 && operatingGrowth > revenueGrowth + 3) {
      lines.push(`매출이 전년 대비 ${signed(revenueGrowth)} 늘어난 가운데 영업이익은 ${signed(operatingGrowth)}로 더 빠르게 증가했습니다. 외형 성장뿐 아니라 수익성 측면에서도 개선 신호가 함께 나타난 모습입니다.`);
    } else if (revenueGrowth > 0 && operatingGrowth < 0) {
      lines.push(`매출은 전년 대비 ${signed(revenueGrowth)} 증가했지만 영업이익은 ${signed(operatingGrowth)}로 감소했습니다. 판매 규모는 커졌어도 원가·판가·제품 구성·일회성 비용 등으로 이익이 충분히 따라오지 못했을 가능성을 점검할 필요가 있습니다.`);
    } else if (revenueGrowth < 0 && operatingGrowth > 0) {
      lines.push(`매출은 전년 대비 ${signed(revenueGrowth)} 감소했지만 영업이익은 ${signed(operatingGrowth)} 증가했습니다. 매출 규모보다 비용 효율화나 수익성이 높은 사업 비중 변화가 실적에 더 크게 작용했는지 확인할 필요가 있습니다.`);
    } else if (revenueGrowth < 0 && operatingGrowth < 0) {
      lines.push(`매출과 영업이익이 각각 ${signed(revenueGrowth)}, ${signed(operatingGrowth)}로 함께 감소했습니다. 시장 수요 둔화나 판매가격 하락처럼 외형과 이익에 동시에 영향을 주는 요인이 있었는지 살펴보는 것이 중요합니다.`);
    } else {
      lines.push(`매출은 전년 대비 ${signed(revenueGrowth)}, 영업이익은 ${signed(operatingGrowth)} 변동했습니다. 두 지표의 방향과 속도가 같은지 비교하면 단순한 매출 성장인지, 수익성까지 동반된 변화인지 구분하기 쉽습니다.`);
    }
  } else if (revenueGrowth !== null) {
    lines.push(`매출은 전년 대비 ${signed(revenueGrowth)} 변동했습니다. 매출 변화가 실제 수익성 개선으로 이어졌는지는 영업이익과 영업이익률을 함께 확인해야 합니다.`);
  }

  if (operatingMargin !== null) lines.push(`영업이익률은 ${operatingMargin.toFixed(1)}%입니다. 같은 매출을 올리더라도 이 비율이 높을수록 본업에서 남기는 이익이 크다는 뜻이므로, 향후에는 절대 이익뿐 아니라 이익률이 유지되는지도 함께 볼 필요가 있습니다.`);
  if (debtRatio !== null) lines.push(`부채비율은 ${debtRatio.toFixed(1)}% 수준으로 확인됩니다. 시장 환경이 좋아도 차입 부담이 빠르게 늘면 재무 여력이 약해질 수 있으므로 투자·증설 이슈가 있는 기업이라면 자금조달 방식도 같이 봐야 합니다.`);
  if (cashConversion !== null) lines.push(`이익의 현금 전환 정도를 나타내는 보조지표는 ${cashConversion.toFixed(1)}% 수준입니다. 회계상 이익이 실제 영업현금 유입으로 연결되는지 확인하면 실적의 질을 판단하는 데 도움이 됩니다.`);
  return lines;
}

function topicParagraph(topic, metrics) {
  const revenueGrowth = safeNumber(metrics?.revenueGrowth);
  const operatingGrowth = safeNumber(metrics?.operatingGrowth);
  const direction = revenueGrowth !== null && operatingGrowth !== null && revenueGrowth > 0 && operatingGrowth > 0 ? '실적 개선' : revenueGrowth !== null && revenueGrowth < 0 ? '실적 둔화' : '최근 실적 변화';
  const examples = topic.examples.map((s) => s.title.replace(/\s+-\s+[^-]+$/, '')).slice(0, 2);
  const evidence = examples.length ? `관련 보도에서는 ‘${examples.join('’, ‘')}’ 같은 이슈가 반복적으로 확인됩니다.` : '';

  const templates = {
    demand: `${topic.label}는 매출의 방향을 해석할 때 가장 먼저 볼 요소입니다. ${evidence} 수요가 실제로 늘었다면 판매량과 가동률 개선으로 이어질 수 있고, 반대로 수요가 약해지면 재고 부담과 가격 경쟁이 커질 수 있습니다. 다만 현재 확인되는 뉴스 흐름만으로 ${direction}의 직접 원인을 확정할 수는 없으므로 회사의 사업부문별 매출과 실적발표 내용을 함께 대조하는 것이 안전합니다.`,
    price: `${topic.label}도 수익성을 좌우할 수 있는 변수입니다. ${evidence} 제품 가격이나 시장 가격이 오르면 판매량이 크게 늘지 않아도 매출과 이익이 개선될 수 있고, 가격 하락기에는 반대 현상이 나타날 수 있습니다. 특히 영업이익이 매출보다 빠르게 변했다면 판가와 원가의 움직임이 이익률에 어떤 영향을 줬는지 확인할 가치가 있습니다.`,
    ai: `${topic.label}가 최근 시장의 주요 화두로 잡힙니다. ${evidence} 이런 수요 확대가 해당 기업의 실제 제품 판매나 사업부 실적에 반영됐다면 성장 동력이 될 수 있습니다. 다만 AI·HBM 같은 키워드가 기사에 많이 등장한다는 사실만으로 회사 전체 실적 개선의 원인이라고 단정해서는 안 되며, 회사가 공시한 사업부별 실적과 수주·판매 데이터를 함께 확인해야 합니다.`,
    fx: `${topic.label}은 수출 비중이 높은 기업의 원화 환산 매출과 수익성에 영향을 줄 수 있습니다. ${evidence} 원화 약세는 해외 매출의 원화 환산액을 키울 수 있지만, 동시에 외화 원재료나 해외 비용 부담도 늘릴 수 있어 방향이 항상 한쪽으로만 작용하지는 않습니다. 따라서 환율 효과는 회사가 실적발표에서 별도로 언급했는지 확인하는 것이 가장 정확합니다.`,
    cost: `${topic.label} 관련 이슈가 반복적으로 보입니다. ${evidence} 매출이 늘어도 원재료비·물류비·인건비가 더 빠르게 증가하면 영업이익률은 떨어질 수 있습니다. 반대로 비용 부담이 완화되면 매출 증가폭이 크지 않아도 이익이 개선될 수 있으므로, 이번 실적은 매출과 영업이익의 증가 속도를 함께 비교해 보는 것이 중요합니다.`,
    investment: `${topic.label} 확대는 단기 실적과 중장기 성장성을 다르게 볼 필요가 있습니다. ${evidence} 설비투자는 향후 생산능력과 경쟁력 확대에 도움이 될 수 있지만, 당장은 현금 유출과 감가상각 부담을 늘릴 수 있습니다. 따라서 투자 뉴스가 많은 시기에는 영업이익뿐 아니라 투자활동 현금흐름과 차입금 변화까지 같이 보는 편이 좋습니다.`,
    export: `${topic.label}의 변화도 현재 실적을 해석하는 데 중요합니다. ${evidence} 해외 수요가 확대되면 매출 성장에 도움이 될 수 있지만 지역별 경기, 환율, 관세 같은 변수가 동시에 작용합니다. 특히 특정 지역 의존도가 높은 기업이라면 매출 증가가 여러 시장에서 고르게 나타난 것인지 확인할 필요가 있습니다.`,
    rate: `${topic.label} 환경은 영업실적과 별개로 순이익과 재무부담에 영향을 줄 수 있습니다. ${evidence} 금리가 높거나 차입이 늘면 이자비용 부담이 커질 수 있기 때문에, 공격적인 투자 국면에서는 부채비율과 금융비용 추이를 함께 확인해야 합니다.`,
    regulation: `${topic.label} 변화는 매출 기회와 비용 부담을 동시에 바꿀 수 있는 외부 변수입니다. ${evidence} 정책 효과는 산업과 기업별로 다르게 나타나므로, 뉴스 자체보다 해당 회사가 공시나 IR 자료에서 실제 영향을 어떻게 설명했는지 확인하는 것이 중요합니다.`,
    inventory: `${topic.label} 흐름은 향후 실적의 선행 신호로 볼 수 있습니다. ${evidence} 수요보다 생산이 빠르게 늘면 재고가 쌓이고 이후 할인판매나 감산으로 이어질 수 있는 반면, 재고가 정상화되는 과정은 가격과 수익성 회복에 긍정적으로 작용할 수 있습니다. 따라서 다음 분기에는 재고자산과 매출 증가 속도를 함께 비교해 보는 것이 좋습니다.`,
  };
  return templates[topic.key] || '';
}

function buildFallbackAnalysis(companyName, year, metrics, sources) {
  const metricLines = metricNarrative(metrics);
  const topics = extractTopics(sources);
  const paragraphs = [];

  paragraphs.push(`${companyName}의 ${year || '최근'}년 재무제표를 시장 상황과 함께 보면, 먼저 숫자의 방향부터 구분해 볼 필요가 있습니다. ${metricLines[0] || '주요 손익지표의 변화가 확인되며, 매출과 이익의 방향을 함께 보는 것이 중요합니다.'}`);

  if (metricLines[1]) paragraphs.push(metricLines[1]);

  if (topics.length) {
    paragraphs.push(topicParagraph(topics[0], metrics));
    if (topics[1]) paragraphs.push(topicParagraph(topics[1], metrics));
  } else {
    paragraphs.push(`최근 관련 자료에서 특정 시장 이슈가 충분히 반복 확인되지 않아 외부 요인을 하나로 좁히지는 않았습니다. 이 경우에는 회사의 실적발표에서 매출 증감 원인, 주요 사업부 실적, 원가와 가격 변화, 환율 효과 등을 순서대로 확인하는 것이 가장 정확합니다.`);
  }

  paragraphs.push(`정리하면, 현재 재무제표에서 확인되는 변화와 최근 시장 이슈 사이에는 연결 가능성이 있지만 기사 흐름만으로 직접적인 인과관계를 확정할 수는 없습니다. 다음 실적에서는 매출 증가가 영업이익률 개선으로 이어지는지, 재고와 영업현금흐름이 같은 방향으로 움직이는지, 회사가 이번 실적의 주요 원인을 어떻게 설명하는지를 함께 확인하는 것이 좋습니다.`);

  return {
    text: paragraphs.filter(Boolean).join('\n\n'),
    topics: topics.map((t) => ({ key: t.key, label: t.label, hits: t.hits })),
    evidenceNote: '시장배경은 최신 보도에서 반복되는 이슈를 묶어 재무 흐름과 연결한 분석 초안입니다. 기사 흐름만으로 직접적인 원인을 확정하지 않습니다.',
  };
}

function collectAnnotations(value, out = []) {
  if (!value || typeof value !== 'object') return out;
  if (Array.isArray(value)) {
    value.forEach((x) => collectAnnotations(x, out));
    return out;
  }
  if (value.type === 'url_citation' && value.url) {
    out.push({ title: value.title || value.url, url: value.url, source: '웹 검색', publishedAt: '' });
  }
  Object.values(value).forEach((x) => collectAnnotations(x, out));
  return out;
}

async function createAiBackground({ companyName, year, metrics, newsSources }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.OPENAI_MODEL;
  if (!model) return null;

  const metricText = JSON.stringify({
    revenueGrowth: safeNumber(metrics?.revenueGrowth),
    operatingGrowth: safeNumber(metrics?.operatingGrowth),
    operatingMargin: safeNumber(metrics?.operatingMargin),
    debtRatio: safeNumber(metrics?.debtRatio),
    cashConversion: safeNumber(metrics?.cashConversion),
  });
  const newsText = newsSources.slice(0, 8).map((x, i) => `${i + 1}. ${x.title}${x.description ? ` / ${x.description.slice(0, 180)}` : ''} (${x.source || '언론사'})`).join('\n');

  const input = `한국어 재무제표 분석 블로그의 '시장 배경과 함께 보기' 섹션을 작성하세요.\n\n기업: ${companyName}\n분석연도: ${year}\n재무지표: ${metricText}\n최근 뉴스 참고:\n${newsText}\n\n작성 순서:\n1) 재무제표에서 실제로 변한 숫자를 먼저 설명\n2) 같은 기간 회사 및 산업에서 반복 확인되는 시장 이슈를 1~2개 묶어서 설명\n3) 그 이슈가 매출·영업이익·이익률에 어떤 경로로 영향을 줄 수 있는지 초보자도 이해하도록 설명\n4) 근거가 명확한 경우와 정황상 가능성인 경우를 구분\n5) 다음 실적에서 확인해야 할 지표로 마무리\n\n중요 규칙:\n- 기사 제목을 나열하지 말 것\n- 3~4개 문단, 650~950자 정도\n- 재무제표를 처음 보는 대학생도 이해 가능한 쉬운 표현\n- 기사에 같은 키워드가 많다는 이유만으로 직접 원인이라고 쓰지 말 것\n- 회사가 원인을 직접 밝혔다는 근거가 없으면 '영향을 줬을 가능성이 있습니다', '함께 확인할 필요가 있습니다'처럼 표현\n- 확인되지 않은 수치나 사업부 기여도를 만들어내지 말 것\n- 전문용어는 괄호로 쉬운 뜻을 설명\n- 투자 권유·주가 전망 금지\n- 본문만 출력`;

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, input, tools: [{ type: 'web_search' }], store: false }),
  });
  if (!response.ok) throw new Error(`AI 시장배경 생성 실패 (${response.status})`);
  const json = await response.json();
  const annotations = collectAnnotations(json);
  const outputText = json.output_text || json.output?.flatMap((x) => x.content || []).filter((x) => x.type === 'output_text').map((x) => x.text).join('\n') || '';
  return { text: outputText.trim(), sources: annotations };
}

export async function POST(request) {
  try {
    const body = await request.json();
    const companyName = String(body?.companyName || '').trim();
    if (!companyName) return Response.json({ error: '기업명이 필요합니다.' }, { status: 400 });

    let newsSources = [];
    try { newsSources = await fetchNews(companyName); } catch (_) {}

    try {
      const ai = await createAiBackground({ companyName, year: body?.year, metrics: body?.metrics || {}, newsSources });
      if (ai?.text) {
        const merged = [...ai.sources, ...newsSources];
        const seen = new Set();
        const sources = merged.filter((s) => s.url && !seen.has(s.url) && seen.add(s.url)).slice(0, 10);
        return Response.json({
          background: ai.text,
          sources,
          mode: 'ai-analysis',
          topics: extractTopics(newsSources).map((t) => ({ key: t.key, label: t.label, hits: t.hits })),
          evidenceNote: 'AI가 웹 검색과 최근 보도를 바탕으로 재무 변화와 시장 이슈를 연결한 분석 초안입니다. 직접적인 실적 원인은 회사 공시·IR 자료로 최종 확인하세요.',
        });
      }
    } catch (error) {
      console.error(error);
    }

    const fallback = buildFallbackAnalysis(companyName, body?.year, body?.metrics || {}, newsSources);
    return Response.json({
      background: fallback.text,
      sources: newsSources.slice(0, 10),
      mode: 'context-analysis',
      topics: fallback.topics,
      evidenceNote: fallback.evidenceNote,
    });
  } catch (error) {
    console.error(error);
    return Response.json({ error: '시장 배경을 생성하지 못했습니다.' }, { status: 500 });
  }
}
