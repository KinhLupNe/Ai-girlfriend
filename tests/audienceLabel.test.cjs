// Task 11: pure label text for the "who is listening" badge.
const test = require('node:test');
const assert = require('node:assert/strict');

const doc = {
  people: [
    { id: 'p1', displayName: 'mẹ anh' },
    { id: 'p2', displayName: 'bạn Nam' }
  ]
};

test('audienceLabelText: solo ẩn nhãn', async () => {
  const { audienceLabelText } = await import('../src/chat/audienceLabel.js');
  assert.equal(audienceLabelText({ mode: 'solo', personId: null, present: ['owner'] }, doc), null);
  assert.equal(audienceLabelText(null, doc), null);
});

test('audienceLabelText: guest, shared, người lạ', async () => {
  const { audienceLabelText } = await import('../src/chat/audienceLabel.js');
  assert.equal(
    audienceLabelText({ mode: 'guest', personId: 'p1', present: ['owner', 'p1'] }, doc),
    'Đang nói với: mẹ anh · chuyện riêng đang khoá'
  );
  assert.equal(
    audienceLabelText({ mode: 'shared', personId: 'p1', present: ['owner', 'p1'] }, doc),
    'Mẹ anh đang nghe · chuyện riêng đang khoá'
  );
  assert.equal(
    audienceLabelText({ mode: 'guest', personId: null, present: ['owner', 'stranger'] }, doc),
    'Đang nói với: khách'
  );
});

test('audienceLabelText: nhiều người có mặt thì gọi tên người chính rồi +N', async () => {
  const { audienceLabelText } = await import('../src/chat/audienceLabel.js');
  assert.equal(
    audienceLabelText({ mode: 'guest', personId: 'p1', present: ['owner', 'p1', 'p2'] }, doc),
    'Đang nói với: mẹ anh +1 · chuyện riêng đang khoá'
  );
  assert.equal(
    audienceLabelText({ mode: 'shared', personId: 'p2', present: ['owner', 'p1', 'p2', 'stranger'] }, doc),
    'Bạn Nam +2 đang nghe · chuyện riêng đang khoá'
  );
});

test('audienceLabelText: id lạ không có trong danh sách coi như khách', async () => {
  const { audienceLabelText } = await import('../src/chat/audienceLabel.js');
  assert.equal(
    audienceLabelText({ mode: 'guest', personId: 'zzz', present: ['owner', 'zzz'] }, doc),
    'Đang nói với: khách'
  );
});
