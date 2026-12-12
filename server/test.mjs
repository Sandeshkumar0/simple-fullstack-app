import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from './app.js';
import { sendHello } from '../client/src/api.js';
test('client API reaches server and health reports ready', async () => {
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try {
    const base=`http://127.0.0.1:${server.address().port}`;
    assert.equal((await (await fetch(base+'/api/health')).json()).status,'ok');
    assert.match((await sendHello('Test User',base)).message,/Test User/);
    await assert.rejects(()=>sendHello('',base),/Name/);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
