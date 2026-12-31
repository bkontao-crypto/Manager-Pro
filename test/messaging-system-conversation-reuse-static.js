'use strict';
const fs = require('fs');
const assert = require('assert');
const api = fs.readFileSync('src/messaging.js', 'utf8');
const shell = fs.readFileSync('public/ext-shell.js', 'utf8');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const start = api.indexOf('async function createSystemConversation(');
const end = api.indexOf('/** Notification interne ciblée', start);
assert(start >= 0 && end > start, 'system conversation helper exists');
const helper = api.slice(start, end);
const checks = [
  ['recipient cohort is deduplicated and sorted', /new Set\(recipientIds\.map\(Number\)/.test(helper) && /\.sort\(\(a, b\) => a - b\)/.test(helper)],
  ['transaction advisory lock serializes concurrent creation', /pg_advisory_xact_lock/.test(helper)],
  ['existing conversation is scoped to client and title', /cv\.client_id = \$1 AND cv\.title = \$2/.test(helper)],
  ['existing conversation is matched by system message kind', /sm\.system_kind = \$3/.test(helper)],
  ['existing conversation requires exact recipient membership', /cardinality\(\$4::bigint\[\]\)/.test(helper) && /NOT EXISTS \([\s\S]*cm\.user_id = ANY\(\$4::bigint\[\]\)/.test(helper)],
  ['new conversation is created only when no matching conversation exists', /if \(!conversationId\) \{[\s\S]*INSERT INTO conversations/.test(helper)],
  ['new messages are appended to the reused conversation', /INSERT INTO messages[\s\S]*conversationId/.test(helper)],
  ['system message states are initialized for each recipient', /INSERT INTO message_states\(message_id, user_id\)/.test(helper)],
  ['one realtime event is emitted by the shared helper', /realtime\.notifyConversation\(result\.conversation_id/.test(helper) && !/const result = await createSystemConversation[\s\S]{0,250}realtime\.notifyConversation/.test(api)],
  ['closing a toast persists read state through the existing API', /message-unread-toast-close[\s\S]*Po\('\/messaging\/messages\/' \+ id \+ '\/read'\)/.test(shell)],
  ['incoming realtime toast ignores already-seen or visible messages', /requestedId[\s\S]*messageToastSeen\.has\(requestedId\)[\s\S]*messageToastVisibleId === requestedId/.test(shell)],
  ['test command is registered', pkg.scripts['test:messaging-system-conversation-reuse'] === 'node test/messaging-system-conversation-reuse-static.js']
];
let failed = 0;
for (const [name, ok] of checks) {
  console.log((ok ? '✓ ' : '✗ ') + name);
  if (!ok) failed++;
}
console.log(`\n${checks.length - failed}/${checks.length} checks passed.`);
if (failed) process.exit(1);
