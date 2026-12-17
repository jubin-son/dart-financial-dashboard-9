// 공시 원문 주석에서 비용 구성(성격별 분류, 판매비와관리비)을 뽑아냅니다.
// 항목 합계가 공시된 총액과 맞을 때만 결과로 인정하고, 맞지 않으면 null을 돌려줍니다.

const UNITS = { 원: 1, 천원: 1e3, 백만원: 1e6, 억원: 1e8 };
const CURRENT = /^당\s*(기|분기|반기|3\s*분기)(말|누적)?$/;
const PREVIOUS = /^전\s*(기|분기|반기|3\s*분기)(말|누적)?$/;
const SUBTOTAL = /소\s*계|합\s*계|총\s*계|^계$/;

const KINDS = [
  {
    key: 'nature',
    label: '성격별 비용',
    title: /성격별|^\d+[-.\d\s]*\.?\s*영업비용/,
    total: /합\s*계|총\s*계|^계$|^성격별\s*비용$|^비용$|영업비용$|^판매비\s*(와|및)\s*(일반)?\s*관리비$|매출원가\s*(와|및).*관리비|^총\s*비용/,
  },
  {
    key: 'sga',
    label: '판매비와관리비',
    title: /판매비\s*(와|및)\s*(일반)?\s*관리비|영업이익/,
    total: /^판매비\s*(와|및)\s*(일반)?\s*관리비(\s*(합계|계|소계))?$|합\s*계|^계$/,
  },
];

function toNumber(cell) {
  const text = cell.replace(/[\s,]/g, '');
  if (/^[-–—]$/.test(text)) return 0;
  const match = text.match(/^([(△▲-]?)(\d+(?:\.\d+)?)\)?$/);
  if (!match) return null;
  return match[1] ? -Number(match[2]) : Number(match[2]);
}

// 문서 줄을 표 행으로 바꾸면서 단위와 당기/전기 구간을 함께 추적합니다.
function readRows(text) {
  const rows = [];
  let unit = null;
  let period = null;
  let cumulative = false;
  for (const line of text.split('\n')) {
    const unitMatch = line.match(/단위\s*[:：]?\s*(백만원|천원|억원|원)/);
    if (unitMatch) unit = UNITS[unitMatch[1]];
    const cells = line.split(' | ').map((cell) => cell.trim());
    if (cells.length <= 2 && CURRENT.test(cells[0])) { period = 'current'; cumulative = false; }
    else if (cells.length <= 2 && PREVIOUS.test(cells[0])) { period = 'previous'; cumulative = false; }
    else if (cells.filter((c) => CURRENT.test(c) || PREVIOUS.test(c)).length >= 2) { period = null; cumulative = false; }
    if (cells.some((cell) => cell.replace(/\s/g, '') === '누적')) cumulative = true;

    const firstNumber = cells.findIndex((cell) => toNumber(cell) !== null);
    if (firstNumber < 1) continue;
    const values = cells.slice(firstNumber).map(toNumber);
    if (values.some((value) => value === null)) continue;
    const label = cells[firstNumber - 1].replace(/\(\*\d*\)|\(주\d*\)/g, '').replace(/,\s*(판관비|성격별.*)$/, '').trim();
    rows.push({ label, values, unit, period, cumulative });
  }
  return rows;
}

function pick(row, which) {
  const { values, cumulative } = row;
  if (row.period) {
    if (row.period !== which) return null;
    return cumulative && values.length >= 2 ? values[1] : values[0];
  }
  if (cumulative && values.length === 4) return values[which === 'current' ? 1 : 3];
  if (values.length === 2) return values[which === 'current' ? 0 : 1];
  return null;
}

// 총액 행에서 위 또는 아래로 항목을 더해 가며 총액과 일치하는 구간을 찾습니다.
function reconcile(rows, totalIndex) {
  const total = rows[totalIndex].value;
  for (const direction of [1, -1]) {
    const items = [];
    let sum = 0;
    for (let i = totalIndex + direction; i >= 0 && i < rows.length; i += direction) {
      if (SUBTOTAL.test(rows[i].label)) continue;
      if (rows[i].value === total && rows[i].label === rows[totalIndex].label) continue;
      items.push(rows[i]);
      sum += rows[i].value;
      // 반올림 차이만 허용합니다.
      if (items.length >= 3 && Math.abs(sum - total) <= items.length) {
        return direction === 1 ? items : items.reverse();
      }
    }
  }
  return null;
}

function readPeriod(rows, which, totalPattern) {
  const values = rows
    .map((row) => ({ label: row.label, value: pick(row, which), unit: row.unit }))
    .filter((row) => row.value !== null && row.unit);
  const candidates = values
    .map((row, index) => ({ ...row, index }))
    .filter((row) => row.value > 0 && totalPattern.test(row.label))
    .sort((a, b) => b.value - a.value);
  for (const candidate of candidates) {
    const items = reconcile(values, candidate.index);
    if (items) {
      return {
        total: candidate.value * candidate.unit,
        items: items.map((item) => ({ label: item.label, value: item.value * candidate.unit })),
      };
    }
  }
  return null;
}

export function extractCostBreakdown(sections, fsDiv) {
  const result = [];
  for (const kind of KINDS) {
    const targets = sections.filter((section) => section.scope === fsDiv && kind.title.test(section.title));
    for (const section of targets) {
      const rows = readRows(section.text);
      const current = readPeriod(rows, 'current', kind.total);
      if (!current) continue;
      const previous = readPeriod(rows, 'previous', kind.total);
      const before = new Map((previous?.items || []).map((item) => [item.label, item.value]));
      result.push({
        key: kind.key,
        label: kind.label,
        source: section.title,
        total: current.total,
        previousTotal: previous?.total ?? null,
        items: current.items
          .map((item) => ({ ...item, previous: before.get(item.label) ?? null, share: (item.value / current.total) * 100 }))
          .sort((a, b) => b.value - a.value),
      });
      break;
    }
  }
  return result;
}
