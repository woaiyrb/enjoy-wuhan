import test from 'node:test';
import assert from 'node:assert/strict';
import { initialProfile, extractProfile, createPlan, changeAfternoonToIndoor, includeCommunity, editItem, planToText } from '../planner.js';

const profile = () => extractProfile('玩两天，住江汉路，带爸妈，少走路，预算500');

test('补问住宿时保留同行人、天数与节奏', () => {
  const first = extractProfile('两天，带爸妈，少走路');
  assert.equal(first.area, '');
  const next = extractProfile('住江汉路', first);
  assert.deepEqual(next, { ...initialProfile(), days: 2, companions: '带爸妈', pace: '少走路', area: '江汉路' });
});
test('修改第二天不会把三天行程误识别为两天', () => {
  const previous = { ...profile(), days: 3 };
  assert.deepEqual(extractProfile('第二天下午改成室内', previous), previous);
});
test('缺少必要条件和不支持的天数不能生成伪行程', () => {
  assert.throws(() => createPlan({ ...profile(), days: 4 }), /1–3/);
  assert.throws(() => createPlan({ ...profile(), area: '' }), /出发区域/);
});
test('室内调整仅改变目标天下午，不修改原版本或其他时段', () => {
  const original = createPlan({ ...profile(), days: 3 });
  const snapshot = structuredClone(original);
  const changed = changeAfternoonToIndoor(original, 2);
  assert.deepEqual(original, snapshot);
  assert.deepEqual(changed.days[0], original.days[0]);
  assert.deepEqual(changed.days[2], original.days[2]);
  assert.deepEqual(changed.days[1].items.filter(i => Number(i.time.slice(0, 2)) < 13), original.days[1].items.filter(i => Number(i.time.slice(0, 2)) < 13));
  assert.ok(changed.days[1].items.filter(i => Number(i.time.slice(0, 2)) >= 13).every(i => i.kind === 'indoor'));
  assert.deepEqual(changed.days[1].items.map(i => i.id), original.days[1].items.map(i => i.id));
});
test('不存在的目标天数不会损坏当前行程', () => {
  const original = createPlan({ ...profile(), days: 1 });
  const snapshot = structuredClone(original);
  assert.throws(() => changeAfternoonToIndoor(original, 2), /没有第 2 天/);
  assert.deepEqual(original, snapshot);
});
test('加入社区只替换第一天下午，并保留其他手动修改', () => {
  const original = editItem(createPlan(profile()), 'd2-morning', { place: '自己决定的活动', note: '保留这条个人备注' });
  const changed = includeCommunity(original);
  assert.deepEqual(changed.days[1], original.days[1]);
  assert.match(changed.days[0].items.find(i => i.id === 'd1-afternoon').note, /需先联系/);
});
test('内联编辑只允许公开编辑字段，重新排序后能导出最新内容', () => {
  const original = createPlan(profile());
  const changed = editItem(original, 'd2-afternoon', { time: '10:00', place: '我的自选地点', note: '<script>只是文本</script>', cost: -100 });
  assert.equal(changed.days[1].items[1].place, '我的自选地点');
  assert.equal(changed.days[1].items[1].cost, 0);
  assert.equal(original.days[1].items.find(i => i.id === 'd2-afternoon').place, '东湖听涛片区');
  assert.match(planToText(changed, profile()), /10:00 我的自选地点/);
  assert.throws(() => editItem(original, 'd2-afternoon', { time: '29:00' }), /时间格式/);
});
