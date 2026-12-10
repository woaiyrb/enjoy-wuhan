import { icon, brandMark } from './icons.js';
import { initialProfile, extractProfile, createPlan, changeAfternoonToIndoor, includeCommunity, editItem, estimate, planToText } from './planner.js';
import { sources, routeInfo, cityTopics, audiences } from './knowledge.js';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const storageKey = 'jiangcheng-dazi:v1';
const freshState = () => ({ profile: initialProfile(), plan: null, messages: [], visited: [], audience: 'visitor', history: [], lastChange: '' });
let state = restore();
let currentRoute = 'home';
let pendingProfile = null;
let storageOkay = true;
let toastTimer;
let revealNextChange = false;

function validPlan(plan) {
  return plan && Array.isArray(plan.days) && plan.days.length > 0 && plan.days.length <= 3 && plan.days.every(d => typeof d.title === 'string' && Array.isArray(d.items) && d.items.every(i => typeof i.id === 'string' && typeof i.time === 'string' && typeof i.place === 'string' && Number.isFinite(i.cost)));
}
function restore() {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey));
    if (!raw || typeof raw.profile !== 'object' || !Array.isArray(raw.messages)) return freshState();
    return { ...freshState(), profile: { ...initialProfile(), ...raw.profile }, plan: validPlan(raw.plan) ? raw.plan : null,
      messages: raw.messages.filter(m => ['user', 'assistant'].includes(m.role) && typeof m.text === 'string').slice(-80),
      visited: Array.isArray(raw.visited) ? raw.visited.filter(r => routeInfo[r]) : [],
      audience: audiences[raw.audience] ? raw.audience : 'visitor',
      history: Array.isArray(raw.history) ? raw.history.filter(h => validPlan(h.plan) && h.profile).slice(-10) : [], lastChange: typeof raw.lastChange === 'string' ? raw.lastChange : '' };
  } catch { return freshState(); }
}
function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); storageOkay = true; }
  catch { storageOkay = false; toast('浏览器暂时无法保存，当前操作仍可继续，请下载行程留存。'); }
  $('#resume-button').hidden = !state.plan;
}
function toast(text) {
  clearTimeout(toastTimer);
  $('#toast').textContent = text;
  $('#toast').classList.add('is-visible');
  toastTimer = setTimeout(() => $('#toast').classList.remove('is-visible'), 3500);
}
function sourceButton(key) {
  return sources[key] ? `<button class="source-button" data-source="${key}">${icon('book')}${esc(sources[key].title)}</button>` : '';
}
function appendMessage(role, text, sourceKeys = [], action = '') {
  state.messages.push({ role, text, sources: sourceKeys, action });
  state.messages = state.messages.slice(-80);
}
function activate(route) {
  const nextRoute = routeInfo[route] ? route : 'home';
  if (nextRoute !== currentRoute) { clearTimeout(toastTimer); $('#toast').classList.remove('is-visible'); }
  currentRoute = nextRoute;
  const isHome = currentRoute === 'home';
  document.body.classList.toggle('is-work', !isHome);
  $('#home-view').hidden = !isHome;
  $('#work-view').hidden = isHome;
  $('#main-nav').classList.remove('is-open');
  $('#menu-toggle').setAttribute('aria-expanded', 'false');
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === currentRoute ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (isHome) { document.title = '江城搭子 — 初来武汉，这一路我陪你'; $('#resume-button').hidden = !state.plan; return; }
  const meta = routeInfo[currentRoute];
  document.title = `${meta.label} · 江城搭子`;
  $('#work-title').textContent = meta.title;
  $('#work-kicker').textContent = meta.eyebrow;
  $('#tab-result').textContent = currentRoute === 'trip' ? '我的行程' : currentRoute === 'community' ? '社区与参访' : currentRoute === 'saig' ? 'SPU 与赛程' : '武汉小手册';
  if (!state.visited.includes(currentRoute)) {
    appendMessage('assistant', meta.intro, meta.source);
    state.visited.push(currentRoute);
    persist();
  }
  setTab('chat');
  renderConversation(); renderPanel();
}
function navigate(route) {
  if (location.hash !== '#' + route) location.hash = route;
  activate(route);
}
function setTab(tab) {
  $('#workspace-grid').dataset.activeTab = tab;
  for (const name of ['chat', 'result']) {
    const active = name === tab;
    $(`#tab-${name}`).setAttribute('aria-selected', String(active));
    $(`#tab-${name}`).tabIndex = active ? 0 : -1;
  }
  if (tab === 'result') revealChanges();
}
function revealChanges() {
  if (!revealNextChange || pendingProfile) return;
  requestAnimationFrame(() => {
    const panel = $('#result-pane');
    const changed = panel.querySelector('.is-changed');
    if (changed && panel.offsetParent !== null) {
      revealNextChange = false;
      const top = changed.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop - 85;
      panel.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  });
}
function renderConversation() {
  $('#messages').innerHTML = state.messages.map(m => `<article class="message ${m.role}"><span class="message-label">${m.role === 'user' ? '我' : '江城搭子'}</span><div class="message-body">${esc(m.text)}</div>${m.sources?.length ? `<div class="message-sources"><span>资料来源</span>${m.sources.map(sourceButton).join('')}</div>` : ''}${m.action === 'plan' ? '<button class="message-action" data-tab="result">看看我的行程 ↗</button>' : m.action === 'checklist' ? '<button class="message-action" data-action="checklist">下载这份参访清单 ↗</button>' : ''}</article>`).join('');
  const prompts = currentRoute === 'trip' && state.plan ? ['第二天下午改成室内', '加入社区参访', '少走一点'] : routeInfo[currentRoute].suggestions;
  $('#quick-actions').innerHTML = prompts.map(p => `<button data-query="${esc(p)}" data-query-route="${currentRoute}">${esc(p)}</button>`).join('');
  requestAnimationFrame(() => { $('#messages').scrollTop = $('#messages').scrollHeight; });
}
function commitPlan(plan, profile, label) {
  if (state.plan) state.history.push({ plan: structuredClone(state.plan), profile: { ...state.profile }, label: state.lastChange });
  state.history = state.history.slice(-10);
  state.plan = plan; state.profile = { ...profile }; state.lastChange = label; pendingProfile = null;
  revealNextChange = Boolean(plan.changedIds?.length);
}
function guessRoute(text, fallback) {
  if (/行程|[一二两三四五六七八九十\d]天|少走|室内|下雨|预算/.test(text)) return 'trip';
  if (/SPU|spu|SAIG|saig|大赛|比赛|报名/.test(text) && !/社区|智民里/.test(text)) return 'saig';
  if (/社区|智民里|学AI|学 AI|企业需求|一人公司|创业/.test(text)) return 'community';
  return fallback || (currentRoute === 'home' ? 'wuhan' : currentRoute);
}
function submitMessage(text, forcedRoute) {
  text = text.trim().slice(0, 600);
  if (!text) { toast('先说说你的想法吧。'); return; }
  const route = guessRoute(text, forcedRoute);
  if (route !== currentRoute) navigate(route);
  appendMessage('user', text);
  if (route === 'trip') answerTrip(text);
  else if (route === 'community') answerCommunity(text);
  else if (route === 'saig') answerSaig(text);
  else answerWuhan(text);
  persist(); renderConversation(); renderPanel();
  $('#home-query').value = ''; $('#chat-query').value = '';
}

function answerTrip(text) {
  const profile = extractProfile(text, state.profile);
  if (profile.days && (profile.days < 1 || profile.days > 3)) {
    appendMessage('assistant', '这一版行程演示支持 1–3 天。可以先选其中几天来安排，已有行程会保留。想先安排几天？'); return;
  }
  if (state.plan && /室内|下雨/.test(text)) {
    const match = text.match(/第([一二两三123])天/);
    const number = match ? ({ 一: 1, 二: 2, 两: 2, 三: 3 }[match[1]] || Number(match[1])) : Math.min(2, state.plan.days.length);
    try {
      const next = changeAfternoonToIndoor(state.plan, number);
      commitPlan(next, profile, `第 ${number} 天下午已调整`);
      appendMessage('assistant', `记住了，第 ${number} 天下午换成室内备选：${next.days[number - 1].items.filter(i => next.changedIds.includes(i.id)).map(i => i.place).join('、')}。\n\n其他时间安排和你的偏好都保留着。博物馆需要先核对开放与预约；如果没有名额，我们再换。你也可以撤销这次调整。`, ['travel'], 'plan');
    } catch (error) { appendMessage('assistant', `${error.message}。可以先调整已有的那一天，或告诉我想安排几天。`); }
    return;
  }
  if (state.plan && /社区|智民里/.test(text) && /加|去|参访|安排|取消/.test(text)) {
    let next;
    if (profile.community) next = includeCommunity(state.plan);
    else {
      next = structuredClone(state.plan);
      const target = next.days[0].items.find(i => i.id === 'd1-afternoon');
      Object.assign(target, createPlan(profile).days[0].items.find(i => i.id === 'd1-afternoon'));
      next.changedIds = [target.id]; next.revision += 1;
    }
    commitPlan(next, profile, profile.community ? '已加入社区参访备选' : '已移除社区参访');
    appendMessage('assistant', profile.community ? '把第一天下午留给 SPU 江岸社区，其他安排保留。\n\n这是待确认的参访备选，需要先联系社区核对接待时间、具体地址和名额；还没有完成预约。也可以到“逛逛社区”准备一份参访问题清单。' : '第一天下午恢复为江汉关博物馆备选，其他安排保留。开放与预约仍需出发前核对。', ['community', 'travel'], 'plan');
    return;
  }
  if (state.plan && /少走|轻松一点|不想走|慢一点/.test(text)) {
    profile.pace = '少走路';
    const next = structuredClone(state.plan);
    next.changedIds = [];
    for (const entry of next.days.flatMap(d => d.items)) {
      if (entry.kind === 'outdoor') { entry.duration = '约 30–45 分钟'; entry.note = '选短段游览，按体力随时休息。' + entry.note.replace(/^选短段游览，按体力随时休息。/, ''); next.changedIds.push(entry.id); }
      if (!/就近|住宿/.test(entry.transport)) entry.transport = '建议打车，按实际路况安排';
    }
    next.revision += 1;
    commitPlan(next, profile, '已调成少走路的节奏');
    appendMessage('assistant', '好，把户外游览缩短为约 30–45 分钟，片区之间建议打车。地点和原来的出发时间保留，把省下的时间留给休息。交通仍需要按当天实际路况确认。', ['travel'], 'plan'); return;
  }
  const changed = JSON.stringify(profile) !== JSON.stringify(state.profile);
  if (!profile.days) { state.profile = profile; appendMessage('assistant', '好，我们按你的节奏来。这一版可以安排 1–3 天，你准备在武汉待几天？'); return; }
  if (!profile.area) {
    state.profile = profile;
    appendMessage('assistant', `${profile.days} 天${profile.companions ? '、' + profile.companions : ''}${profile.pace ? '、' + profile.pace : ''}，记住了。\n\n你住哪一片，或者从哪里出发？比如江汉路、汉口站、武昌或光谷。还没订住宿，也可以先选一个出发区域。`); return;
  }
  if (!state.plan || changed) {
    const next = createPlan(profile);
    commitPlan(next, profile, state.plan ? '已按新需求更新行程' : '你的武汉行程已准备好');
    const cost = estimate(next);
    appendMessage('assistant', `安排好了：${profile.days} 天，从${profile.area}附近出发${profile.companions ? '，' + profile.companions : ''}。\n\n按片区把行程分开，留出午餐和休息时间${profile.pace === '少走路' ? '，户外也选短段慢逛' : ''}。每人参考预算约 ¥${cost.low}–${cost.high}，不含住宿和往返武汉的大交通。\n\n可以继续说“第二天下午改成室内”，也可以点行程旁的铅笔自己改。这里的路线是示例安排，交通、预约与费用请出发前核对。`, ['travel', ...(profile.community ? ['community'] : [])], 'plan');
    if (window.innerWidth <= 620) toast('行程准备好了，点“我的行程”就能查看。');
    return;
  }
  appendMessage('assistant', '你的安排还在，随时可以接着改。这一版可以试试“第二天下午改成室内”“加入社区参访”“少走一点”，或点行程旁的铅笔修改具体地点和时间。其他更复杂的需求可以先记在行程备注里。', [], 'plan');
}

function answerWuhan(text) {
  if (/吃|美食|早餐|过早|热干面/.test(text)) appendMessage('assistant', '来武汉，可以从“过早”开始——也就是吃早餐。热干面、豆皮都是可以了解的本地风味。\n\n材料中介绍了户部巷、粮道街、吉庆街等美食街区。建议选离住处顺路的一片，慢慢吃、慢慢逛；店铺、营业时间和价格以现场为准。\n\n想把美食排进行程，可以告诉我“玩两天，住江汉路”。', ['travel']);
  else if (/黄鹤楼|东湖|山水/.test(text)) appendMessage('assistant', '黄鹤楼和东湖，适合认识武汉的两种气质。\n\n黄鹤楼在武昌蛇山，可以看江与城市景观，也能沿着诗词读一段历史。东湖适合沿湖散步，时间和体力有限时，选一个片区慢逛就好。\n\n如果带爸妈，建议保留休息时间，按体力决定是否登楼，不把绕湖当作必须完成的任务。门票、开放与预约请出发前核对。', ['travel']);
  else if (/街|汉口|建筑/.test(text)) appendMessage('assistant', '想看武汉的街巷，可以从汉口的黎黄陂路、巴公房子和咸安坊这些街区开始了解。\n\n老建筑、市井生活和新店铺交织在一起，适合选一小片慢慢走。你提供的手册也介绍了这些地方的历史与城市更新。要不要安排一段不赶路的汉口半日？', ['travel']);
  else appendMessage('assistant', '武汉在长江与汉江交汇处，汉口、武昌、汉阳三镇相望。\n\n第一次来，可以这样认识它：\n· 看山水：黄鹤楼与东湖。\n· 逛街巷：汉口的历史街区。\n· 尝烟火：从热干面、豆皮和一顿过早开始。\n\n你更喜欢哪一种？也可以直接告诉我待几天、住哪里，我帮你安排。', ['overview', 'travel']);
}
function answerCommunity(text) {
  if (/学生|学习|学AI|学 AI|新手/.test(text)) state.audience = 'student';
  else if (/企业|业务|客户|公司需求|合作/.test(text) && !/一人公司/.test(text)) state.audience = 'business';
  else if (/创业|一人公司|OPC|opc/.test(text)) state.audience = 'creator';
  else if (/参观|游客|参访/.test(text)) state.audience = 'visitor';
  const audience = audiences[state.audience];
  const intro = state.audience === 'student' ? '想学 AI，可以重点了解社区“以订单养才”的方式：跟着有交付经验的人参与真实项目，练习理解需求、使用工具和完成成果。'
    : state.audience === 'business' ? '带着企业需求来，建议先把业务问题、现有流程和希望验收的结果说清楚，再了解 AI 工坊与项目交付的合作方式。'
    : state.audience === 'creator' ? '想做一人公司，可以重点了解社区面向 OPC 等创业主体提供的订单、技术应用、协作与市场支持。具体可用资源和申请条件需要向社区确认。'
    : '数命 SPU 社区把真实项目、人才培养和创业支持结合起来。材料介绍了江岸智民里、光谷创新天地两处布局，以及 AI 工坊、智能体体验等方向。部分内容属于规划，当前开放与接待安排需要确认。';
  appendMessage('assistant', `${intro}\n\n我帮你准备了三个适合现场问的问题：\n${audience.questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}\n\n可以下载留着，联系社区时一起核对。`, ['community'], 'checklist');
}
function answerSaig(text) {
  if (/时间|什么时候|赛程|报名|开始|截止/.test(text)) appendMessage('assistant', '根据 2026 年 12 月 10 日核对的赛事官网信息：\n\n· 线上报名继续开放，截止时间以官网公告为准。\n· 2026 年 12 月 17 日：选手签到、彩排与欢迎会。\n· 2026 年 12 月 18、19 日：每天 10:00—18:00 线下比赛，两天共 16 小时，不通宵。\n· 2026 年 12 月 20 日：当天不比赛，晚上为闭幕 AI 联欢会，凭邀请入场。\n· 市场检验至 2027 年 3 月 31 日。\n\n以上均为北京时间。官网另有赛程可能顺延的说明，具体安排与参与资格以主办方后续公告为准；本页不会自动同步官网。', ['saig']);
  else if (/要求|题目|比赛|大赛|SAIG|saig/.test(text)) appendMessage('assistant', '材料里的线上赛题目，是做一个“武汉数命 SPU 城市 AI 接待员”，要具备四项功能：\n\n1. 介绍武汉。\n2. 介绍数命 SPU 社区。\n3. 给出武汉旅游规划。\n4. 介绍数命 SPU 与 SAIG 比赛。\n\n赛事也关注作品能否解决实际问题、形成可用成果，并在后续使用中持续交付。我们现在这个网页，就是围绕这四项做的交互演示。', ['saig']);
  else appendMessage('assistant', 'SPU 的全称是 Super Person Unit，当前赛事官网称为“超级人类单元”：一个人 + AI，就是一个完整的生产单元。\n\n举个例子：一个人接到客户的宣传需求，先判断目标，再借助 AI 整理资料、制作内容、组织任务，最后交付能验收的成果，并对错误负责。\n\n原始材料还介绍了五项能力：独立判断、调用 AI、组织任务、完成交付、承担责任。人的判断和责任，是整件事的基础。', ['spu']);
}

function renderPanel() {
  if (currentRoute === 'trip') renderTrip();
  else if (currentRoute === 'wuhan') renderCity();
  else if (currentRoute === 'community') renderCommunity();
  else if (currentRoute === 'saig') renderSaig();
}
function profileTags(profile) {
  const entries = [['days', `${profile.days} 天`], ['area', `${profile.area}出发`], ['companions', profile.companions], ['pace', profile.pace], ['budget', profile.budget ? `预算 ¥${profile.budget}/人` : ''], ['community', profile.community ? '社区参访备选' : '']];
  return entries.filter(([, label]) => label).map(([key, label]) => `<span class="profile-tag ${['days', 'area'].includes(key) ? 'is-fixed' : ''}">${key === 'area' ? icon('pin') : ''}${esc(label)}${!['days', 'area'].includes(key) ? `<button data-remove-preference="${key}" aria-label="移除偏好：${esc(label)}">${icon('close')}</button>` : ''}</span>`).join('');
}
function renderTrip() {
  if (!state.plan) {
    $('#result-content').innerHTML = `<div class="panel-paper"><div class="panel-heading"><span class="eyebrow">A JOURNEY THAT FEELS LIKE YOU</span><h2>你的武汉，慢慢安排。</h2><p>从你的时间和偏好开始，留一点余地给好风景。</p></div><div class="empty-plan">${icon('calendar')}<h3>好旅程，从了解你开始。</h3><p>${state.profile.days ? `已经记住你想玩 ${state.profile.days} 天。` : '你打算待几天？'}告诉我住宿或出发区域，我把每天的安排整理在这里。</p><div class="mini-tags"><span>1–3 天</span><span>可随时修改</span><span>保存在本设备</span></div><button class="primary-button" data-action="sample">先看看一份两日行程 ${icon('arrow')}</button><small>示例：住江汉路 · 带爸妈 · 少走路</small></div></div>`;
    return;
  }
  const { plan, profile } = state;
  const cost = estimate(plan);
  $('#result-content').innerHTML = `<div class="panel-paper itinerary-paper"><div class="trip-heading"><div class="trip-title-line"><div><span class="eyebrow">A LITTLE PLAN, A LOVELY JOURNEY</span><h2>我的武汉 <span>${plan.days.length} 日记</span></h2><p>${icon('pin')} ${esc(profile.area)}出发 · ${storageOkay ? '已保存在此设备' : '请下载留存'}</p></div><button class="secondary-button download-button" data-action="download" aria-label="下载我的行程">${icon('download')}<span class="button-label">下载</span></button></div><div class="profile-tags">${profileTags(pendingProfile || profile)}</div>${pendingProfile ? '<div class="profile-update"><span>偏好已修改，确认后重新安排行程。</span><div><button data-action="apply-preferences">更新行程</button><button class="cancel-update" data-action="cancel-preferences">取消</button></div></div>' : ''}</div><div class="trip-budget">${icon('leaf')}<span>给旅程留一点从容</span><strong>¥${cost.low}–${cost.high}<small>/ 人 · 示例估算</small></strong></div>${plan.days.map((d, index) => `<section class="itinerary-day" aria-label="第${index + 1}天行程"><div class="day-heading"><span class="day-number">DAY<strong>${String(index + 1).padStart(2, '0')}</strong></span><div><h3>${esc(d.title)}</h3><p>${esc(d.subtitle)}</p></div><span class="zone-label">${esc(d.zone)}</span></div><div class="timeline">${d.items.map(i => `<article class="trip-item ${plan.changedIds?.includes(i.id) ? 'is-changed' : ''}" data-item-id="${esc(i.id)}"><div class="item-top"><time class="item-time">${esc(i.time)}</time>${i.kind === 'indoor' ? '<span class="indoor-label">室内</span>' : ''}${plan.changedIds?.includes(i.id) ? `<span class="changed-label">${icon('check')}已调整</span>` : ''}<button class="edit-button" data-edit="${esc(i.id)}" aria-label="编辑第${index + 1}天${esc(i.time)}${esc(i.place)}">${icon('edit')}</button></div><div class="item-main"><div><h4>${esc(i.place)}</h4><div class="item-meta"><span>${icon('clock')}${esc(i.duration)}</span><span>参考 ¥${i.cost}/人</span></div><p>${esc(i.note)}</p><p class="transport-note">${esc(i.transport)}</p></div><img class="item-image" src="assets/${esc(i.image)}.webp" alt="${esc(i.place)}相关资料图片" width="64" height="63" loading="lazy"></div></article>`).join('')}</div></section>`).join('')}<div class="trip-foot"><div class="trip-notice">${icon('info')}<p>预算不含住宿和往返武汉的大交通；餐饮与市内交通为示例估算。${profile.budget && cost.low > profile.budget ? '目前估算已超过设定预算，可继续调整活动。' : ''}出发前请核对开放、预约、票价与实际交通，社区参访需要另行联系。</p></div><div class="trip-sources">${sourceButton('travel')}${profile.community ? sourceButton('community') : ''}</div></div></div>${state.history.length ? `<div class="undo-bar"><span>${icon('check')} ${esc(state.lastChange)}</span><button data-action="undo">${icon('undo')}撤销</button></div>` : ''}`;
  revealChanges();
}
function renderCity() {
  $('#result-content').innerHTML = `<div class="panel-paper"><div class="city-panel-hero"><img src="assets/east-lake.webp" alt="武汉东湖的湖水与绿道" width="683" height="484"><div><h2>武汉，值得慢慢喜欢。</h2><p>一城三镇 · 两江风光 · 无数种日常</p></div></div><div class="panel-heading"><span class="eyebrow">PICK YOUR KIND OF WUHAN</span><h2>你想先遇见哪一面？</h2><p>从喜欢的风景开始，再把它放进你的旅程里。</p></div><div class="city-topic-list">${cityTopics.map(t => `<article class="city-topic"><img src="assets/${t.image}.webp" width="90" height="87" alt="${esc(t.tag)}相关武汉实景"><div><small>${esc(t.tag)}</small><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></div><button data-query="${esc(t.query)}" data-query-route="wuhan" aria-label="了解${esc(t.title)}">${icon('diagonal')}</button></article>`).join('')}</div><div class="panel-footer"><button class="primary-button" data-route="trip">把喜欢的武汉，排进行程 ${icon('arrow')}</button><div class="trip-sources">${sourceButton('travel')}${sourceButton('overview')}</div></div></div>`;
}
function renderCommunity() {
  const audience = audiences[state.audience];
  $('#result-content').innerHTML = `<div class="panel-paper"><div class="community-hero"><img src="assets/community-1.webp" width="700" height="400" alt="数命SPU社区材料里的江岸里份实拍"></div><div class="panel-heading"><span class="eyebrow">SHUMING SPU COMMUNITY</span><h2>在这里，把想法做成事情。</h2><p>真实订单、项目实践、人与 AI 协作。<br>带着你的问题，认识数命 SPU 社区。</p></div><div class="audience-tabs" aria-label="选择你的参访身份">${Object.entries(audiences).map(([key, a]) => `<button data-audience="${key}" aria-pressed="${state.audience === key}">${a.label}</button>`).join('')}</div><div class="audience-content"><h3>${audience.title}</h3><p>${audience.description}</p><ol class="question-list">${audience.questions.map(q => `<li>${q}</li>`).join('')}</ol><div class="community-actions"><button class="primary-button" data-action="checklist">${icon('download')}带上这份参访清单</button><button class="secondary-button" data-query="在行程中加入社区参访" data-query-route="trip">${icon('calendar')}加入旅程备选</button></div><p class="community-info">江岸智民里 / 光谷创新天地 · 参访请提前联系。<br>场地、服务与活动以社区当前实际安排为准。</p><div class="trip-sources">${sourceButton('community')}</div></div></div>`;
}
function renderSaig() {
  $('#result-content').innerHTML = `<div class="panel-paper"><div class="panel-heading"><span class="eyebrow">YOUR JUDGMENT, SUPERPOWERED</span><h2>从一个人，到更多可能。</h2><p>先理解 SPU，再认识这场围绕真实需求的 AI 大赛。</p></div><div class="spu-definition"><span>SUPER PERSON UNIT</span><h3>人有判断，AI 有力量。</h3><p>SPU，超级人类单元。个人借助 AI 组织资源、完成交付，并对结果承担责任。</p><div class="abilities">${['独立判断', '调用 AI', '组织任务', '完成交付', '承担责任'].map(a => `<span>${a}</span>`).join('')}</div></div><div class="competition"><h3>SAIG 数命 SPU 国际 AI 大赛</h3><p>以真实场景、需求和订单为题，连接参赛者与实际使用场景。以下信息于 2026 年 12 月 10 日核对官网，时间均为北京时间。</p><div class="event-list"><article class="event"><div class="event-date">报名中<small>截止待公告</small></div><div><h4>线上报名继续开放</h4><p>同步提交项目简介与公开视频链接，发布时添加 #SAIG。</p></div></article><article class="event"><div class="event-date">12.17<small>2026</small></div><div><h4>选手签到与彩排</h4><p>到武汉签到、检查设备并参加全流程彩排。</p></div></article><article class="event"><div class="event-date">12.18—19<small>每天10:00—18:00</small></div><div><h4>16 小时线下比赛</h4><p>两天现场承接真实订单，每天统一收工、不通宵。</p></div></article><article class="event"><div class="event-date">12.20<small>晚上</small></div><div><h4>闭幕 AI 联欢会</h4><p>当天不比赛，光谷晚间活动凭邀请入场。</p></div></article><article class="event"><div class="event-date">至03.31<small>2027</small></div><div><h4>市场检验</h4><p>结合真实应用与用户反馈，检验交付与持续运行。</p></div></article></div><a class="text-link competition-link" href="https://www.dlife.love" target="_blank" rel="noopener noreferrer">查看主办方官方信息 ${icon('diagonal')}</a><p class="event-notice">本页不会自动同步官网。官网另有赛程可能顺延的说明，具体通知、参与资格及后续调整以主办方为准。</p><div class="trip-sources">${sourceButton('spu')}${sourceButton('saig')}</div></div></div>`;
}

function openSources(keys) {
  $('#source-content').innerHTML = keys.filter(k => sources[k]).map(key => { const s = sources[key]; return `<section class="source-record"><h3>${esc(s.title)}</h3><p class="source-date">${esc(s.date)}</p><p>${esc(s.detail)}</p><small>定位：${esc(s.locator)}</small></section>`; }).join('');
  $('#source-dialog').showModal();
}
function downloadText(name, text) {
  const url = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadChecklist() {
  const audience = audiences[state.audience];
  downloadText('江城搭子-SPU社区参访清单.txt', `数命 SPU 社区参访问题清单\n身份：${audience.label}\n\n${audience.title}\n${audience.description}\n\n${audience.questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}\n\n联系社区时请先核对具体地址、接待时间、预约和参与条件。本清单不代表已完成预约。\n资料来源：用户提供的《数命SPU社区说明》，原文未标注发布日期。`);
  toast('参访清单已下载，记得提前联系社区。');
}
function runAction(action) {
  if (action === 'all-sources') openSources(Object.keys(sources));
  if (action === 'sample') { submitMessage('玩两天，住江汉路，带爸妈，少走路', 'trip'); setTab('result'); }
  if (action === 'download' && state.plan) { downloadText('江城搭子-我的武汉行程.txt', planToText(state.plan, state.profile)); toast('行程已下载，愿你在武汉玩得开心。'); }
  if (action === 'checklist') downloadChecklist();
  if (action === 'reset') $('#reset-dialog').showModal();
  if (action === 'confirm-reset') {
    state = freshState(); pendingProfile = null; persist(); $('#reset-dialog').close(); activate(currentRoute); toast('新的旅程，从这里开始。');
  }
  if (action === 'undo' && state.history.length) {
    const previous = state.history.pop(); state.plan = previous.plan; state.profile = previous.profile; state.lastChange = previous.label; pendingProfile = null;
    appendMessage('assistant', '已撤销上一次行程修改，安排和偏好一起恢复了。', [], 'plan'); persist(); renderConversation(); renderTrip(); toast('已恢复上一个安排。');
  }
  if (action === 'cancel-preferences') { pendingProfile = null; renderTrip(); }
  if (action === 'apply-preferences' && pendingProfile) {
    commitPlan(createPlan(pendingProfile), pendingProfile, '已按新偏好重新安排');
    appendMessage('assistant', '已按你确认的新偏好重新安排行程。需要的话，可以撤销并恢复上一次安排。', ['travel'], 'plan'); persist(); renderConversation(); renderTrip(); toast('行程已按新偏好更新。');
  }
}

$('#brand-icon').innerHTML = brandMark;
$('#menu-toggle').innerHTML = icon('menu');
$('#chat-send').innerHTML = icon('send');
$('#reset-button').innerHTML = icon('undo') + '重新开始';
document.querySelectorAll('[data-close].icon-button').forEach(button => button.innerHTML = icon('close'));
$('#resume-button').hidden = !state.plan;

document.addEventListener('click', event => {
  const button = event.target.closest('button, a');
  if (!button) return;
  if (button.classList.contains('skip-link')) {
    event.preventDefault(); $('#main').tabIndex = -1; $('#main').focus(); return;
  }
  if (button.dataset.close !== undefined) button.closest('dialog')?.close();
  if (button.dataset.route) navigate(button.dataset.route);
  if (button.dataset.tab) setTab(button.dataset.tab);
  if (button.dataset.action) runAction(button.dataset.action);
  if (button.dataset.source) openSources([button.dataset.source]);
  if (button.dataset.query) submitMessage(button.dataset.query, button.dataset.queryRoute);
  if (button.dataset.audience) { state.audience = button.dataset.audience; persist(); renderCommunity(); }
  if (button.dataset.removePreference) {
    pendingProfile ||= { ...state.profile };
    const key = button.dataset.removePreference;
    pendingProfile[key] = key === 'budget' ? null : key === 'community' ? false : '';
    renderTrip();
  }
  if (button.dataset.edit) {
    const entry = state.plan?.days.flatMap(d => d.items).find(i => i.id === button.dataset.edit);
    if (!entry) return;
    $('#edit-id').value = entry.id; $('#edit-time').value = entry.time; $('#edit-place').value = entry.place; $('#edit-note').value = entry.note;
    $('#edit-dialog').showModal();
  }
});
$('#menu-toggle').addEventListener('click', () => {
  const open = $('#main-nav').classList.toggle('is-open'); $('#menu-toggle').setAttribute('aria-expanded', String(open));
});
$('#home-form').addEventListener('submit', event => { event.preventDefault(); submitMessage($('#home-query').value); });
$('#chat-form').addEventListener('submit', event => { event.preventDefault(); submitMessage($('#chat-query').value, currentRoute); });
for (const name of ['home-query', 'chat-query']) {
  $(`#${name}`).addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $(`#${name}`).form.requestSubmit(); }
  });
}
$('#edit-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const next = editItem(state.plan, $('#edit-id').value, { time: $('#edit-time').value, place: $('#edit-place').value.trim(), note: $('#edit-note').value.trim() });
    commitPlan(next, state.profile, '已保存你的手动修改'); $('#edit-dialog').close();
    appendMessage('assistant', '这处修改已经保存，其他安排保留。更换地点后，记得再核对交通、费用和预约。', [], 'plan');
    persist(); renderConversation(); renderTrip(); toast('这处安排，按你的想法改好了。');
  } catch (error) { toast(error.message); }
});
$('#resume-button').addEventListener('click', () => { navigate('trip'); setTab('result'); });
document.querySelector('.mobile-tabs').addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault(); const next = event.key === 'Home' ? 'chat' : event.key === 'End' ? 'result' : $('#workspace-grid').dataset.activeTab === 'chat' ? 'result' : 'chat';
  setTab(next); $(`#tab-${next}`).focus();
});
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); } }));
window.addEventListener('hashchange', () => activate(location.hash.slice(1)));
activate(location.hash.slice(1));
