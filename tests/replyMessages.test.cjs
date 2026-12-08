const test = require('node:test');
const assert = require('node:assert/strict');
const { splitReplyMessages, MAX_MESSAGES } = require('../electron/services/replyMessages.cjs');

test('tách câu trả lời thành các tin theo dòng: bỏ dòng trống, tối đa 3 tin', () => {
  assert.equal(MAX_MESSAGES, 3);
  assert.deepEqual(splitReplyMessages('Trời ơi chán thật á\n\nEm vừa nghe một bài hay lắm\n  Anh nghe thử không?  '), [
    'Trời ơi chán thật á',
    'Em vừa nghe một bài hay lắm',
    'Anh nghe thử không?'
  ]);
  assert.deepEqual(splitReplyMessages('Một câu thôi.'), ['Một câu thôi.']);
  assert.deepEqual(splitReplyMessages('   \n '), []);
});

test('nhiều hơn 3 dòng thì gộp phần thừa vào tin cuối, không mất chữ', () => {
  assert.deepEqual(splitReplyMessages('a\nb\nc\nd\ne'), ['a', 'b', 'c d e']);
  assert.deepEqual(splitReplyMessages('a\r\nb'), ['a', 'b']);
});
