export const initialProfile = () => ({ days: null, companions: '', pace: '', area: '', budget: null, community: false });
const numeral = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

export function extractProfile(text, previous = initialProfile()) {
  const p = { ...previous };
  const days = text.match(/(?<!第)([一二两三四五六七八九十]|\d{1,2})\s*天/);
  if (days) p.days = numeral[days[1]] || Number(days[1]);
  if (/爸妈|父母|老人|长辈/.test(text)) p.companions = '带爸妈';
  else if (/孩子|亲子|宝宝|小孩/.test(text)) p.companions = '亲子出游';
  else if (/朋友|同学|闺蜜/.test(text)) p.companions = '和朋友';
  else if (/一个人|独自|独行/.test(text)) p.companions = '一个人';
  if (/少走|不想走|慢一点|轻松|走累|走路少/.test(text)) p.pace = '少走路';
  if (/正常节奏|取消少走路|可以多走/.test(text)) p.pace = '';
  const area = ['江汉路', '汉口站', '武汉站', '武昌站', '光谷', '汉口', '武昌', '汉阳', '东湖', '街道口'].find(a => text.includes(a));
  if (area && (/住|住宿|酒店|出发|在|附近|从/.test(text) || text.trim() === area)) p.area = area;
  const budget = text.match(/预算\s*(?:是|为|大约|大概|约|每人|人均|总共)*\s*[¥￥]?\s*(\d{2,5})/);
  if (budget) p.budget = Number(budget[1]);
  if (/社区|智民里/.test(text) && /想|加|去|参访|逛|了解|看/.test(text)) p.community = true;
  if (/取消社区|不去社区|去掉社区/.test(text)) p.community = false;
  return p;
}

const item = (id, time, place, duration, transport, cost, note, image, kind = 'outdoor') => ({ id, time, place, duration, transport, cost, note, image, kind });

export function createPlan(profile) {
  if (!Number.isInteger(profile.days) || profile.days < 1 || profile.days > 3) throw new RangeError('演示行程支持 1–3 天');
  if (!profile.area) throw new Error('请先补充住宿或出发区域');
  const easy = profile.pace === '少走路' || profile.companions === '带爸妈';
  const ride = easy ? '建议打车，按实际路况安排' : '地铁结合短途步行，出发前核对路线';
  const saving = profile.budget !== null && profile.budget <= 200;
  const days = [
    { id: 'day-1', title: '汉口慢生活', subtitle: '街巷烟火，把步子放慢', zone: '汉口片区', items: [
      item('d1-breakfast', '09:00', `${profile.area}附近过早`, '约 45 分钟', '从住宿附近开始', 25, '热干面或豆皮，选一家顺路的早餐店。', 'food-street', 'indoor'),
      item('d1-morning', '10:30', '黎黄陂路街区', easy ? '约 45 分钟' : '约 1 小时', ride, 0, easy ? '选一小段街巷慢逛，随时找咖啡馆坐坐。' : '看看老建筑，留一点时间给街巷和咖啡。', 'hankou'),
      item('d1-lunch', '12:00', '汉口午餐与午休', '约 2 小时', '就近用餐', saving ? 35 : 55, '留出完整休息时间，不把一天排得太满。', 'food-street', 'indoor'),
      profile.community
        ? item('d1-afternoon', '14:30', 'SPU 江岸社区参访', '约 1 小时', ride, 0, '参访为待确认安排，需先联系社区核对地址、接待时间与名额。', 'community-1', 'indoor')
        : item('d1-afternoon', '14:30', '江汉关博物馆', '约 1 小时', ride, 0, '了解汉口城市记忆；开放与预约情况需出发前核实。', 'jianghanguan', 'indoor'),
      item('d1-evening', '17:00', '汉口江滩看江', easy ? '约 30 分钟' : '约 1 小时', ride, 0, '选一段临江步道看看江景；天气不适合时可换室内。', 'river-evening'),
    ] },
    { id: 'day-2', title: '武昌山水之间', subtitle: '黄鹤楼下，东湖风里', zone: '武昌片区', items: [
      item('d2-morning', '09:30', saving ? '黄鹤楼周边街区' : '黄鹤楼公园', easy ? '约 1 小时' : '约 1.5 小时', ride, saving ? 0 : 70, saving ? '以外观和街区游览为主，不含入园。' : '可按体力决定是否登楼；票价为材料所载参考，优惠与开放情况需核对。', 'yellow-crane'),
      item('d2-lunch', '11:30', '武昌午餐与休息', '约 2 小时', '就近用餐', saving ? 35 : 55, '把午休留出来，下午再慢慢出发。', 'food-street', 'indoor'),
      item('d2-afternoon', '14:00', '东湖听涛片区', easy ? '约 45 分钟' : '约 1.5 小时', ride, 0, easy ? '选择靠近入口的一小段湖边步道，坐坐看看湖。' : '沿湖散步，按体力决定距离，不安排绕湖一整圈。', 'east-lake'),
      item('d2-evening', '17:00', '中华路城市阳台', easy ? '约 30 分钟' : '约 1 小时', ride, 0, '看长江大桥和江岸风景；是否看得到晚霞以当天为准。', 'river-evening'),
    ] },
    { id: 'day-3', title: '留半日给文化', subtitle: '从一件文物，读懂一座城', zone: '武昌片区', items: [
      item('d3-morning', '09:30', '湖北省博物馆', '约 2 小时', ride, 0, '需提前核对预约、开放日期与可用时段，预约成功后再确认行程。', 'hubei-museum', 'indoor'),
      item('d3-lunch', '12:00', '午餐与午休', '约 2 小时', '就近用餐', saving ? 35 : 55, '行程留白，适合带长辈或孩子的节奏。', 'food-street', 'indoor'),
      item('d3-afternoon', '14:30', '东湖畔自由时光', '约 1 小时', ride, 0, '找一处湖边坐坐，也可以提前结束，为返程留足余量。', 'east-lake'),
    ] },
  ];
  return { id: 'wuhan-plan', days: days.slice(0, profile.days), changedIds: [], revision: 1 };
}

export function changeAfternoonToIndoor(plan, targetDay = 2) {
  if (!plan?.days[targetDay - 1]) throw new RangeError(`当前没有第 ${targetDay} 天的安排`);
  const next = structuredClone(plan);
  const target = next.days[targetDay - 1];
  const afternoon = target.items.filter(i => Number(i.time.split(':')[0]) >= 13);
  for (const [index, entry] of afternoon.entries()) {
    Object.assign(entry, index === 0
      ? { place: targetDay === 1 ? '江汉关博物馆' : '湖北省博物馆', kind: 'indoor', duration: '约 1.5 小时', cost: 0, note: '室内备选，需先核对开放与预约；无名额时可再换方案。', image: targetDay === 1 ? 'jianghanguan' : 'hubei-museum' }
      : { place: '就近室内茶歇', kind: 'indoor', duration: '约 45 分钟', cost: 35, note: '游览结束后就近找室内休息点，店铺和消费以现场为准。', image: 'food-street' });
  }
  next.changedIds = afternoon.map(i => i.id);
  next.revision += 1;
  return next;
}

export function includeCommunity(plan) {
  const next = structuredClone(plan);
  const entry = next.days[0]?.items.find(i => i.id === 'd1-afternoon');
  if (!entry) return next;
  Object.assign(entry, { place: 'SPU 江岸社区参访', kind: 'indoor', duration: '约 1 小时', cost: 0, image: 'community-1', note: '参访为待确认安排，需先联系社区核对地址、接待时间与名额。' });
  next.changedIds = [entry.id];
  next.revision += 1;
  return next;
}

export function editItem(plan, id, updates) {
  const next = structuredClone(plan);
  const entry = next.days.flatMap(d => d.items).find(i => i.id === id);
  if (!entry) throw new Error('没有找到这项行程');
  const allowed = Object.fromEntries(Object.entries(updates).filter(([key]) => ['time', 'place', 'note'].includes(key)));
  if (allowed.time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(allowed.time)) throw new Error('时间格式应为 HH:MM');
  if ('place' in allowed && !allowed.place.trim()) throw new Error('请填写地点或活动名称');
  Object.assign(entry, allowed);
  next.days.forEach(d => d.items.sort((a, b) => a.time.localeCompare(b.time)));
  next.changedIds = [id]; next.revision += 1;
  return next;
}

export function estimate(plan) {
  const sum = plan.days.flatMap(d => d.items).reduce((n, i) => n + i.cost, 0);
  return { low: sum, high: sum + plan.days.length * 100 };
}

export function planToText(plan, profile) {
  const cost = estimate(plan);
  return `江城搭子 · 我的武汉行程\n${profile.days} 天 · ${profile.area}出发 · ${profile.companions || '自由出游'} · ${profile.pace || '舒适节奏'}\n\n` +
    plan.days.map((d, index) => `第 ${index + 1} 天 | ${d.title}\n` + d.items.map(i => `${i.time} ${i.place}（${i.duration}）\n交通：${i.transport}\n参考费用：¥${i.cost}/人\n${i.note}`).join('\n\n')).join('\n\n──────────\n\n') +
    `\n\n参考预算：¥${cost.low}–${cost.high}/人，不含住宿和往返武汉的大交通。餐饮及市内交通为示例估算，不是报价。\n资料：用户提供的《2026武汉旅游产品手册》《数命SPU社区说明》。开放、预约、票价与接待安排请出发前向官方核实。\n此文件来自本地资料交互演示，未连接在线模型。`;
}
