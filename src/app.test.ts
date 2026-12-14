import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import type {AddressInfo} from 'node:net';
import app from './app';

test('POST /api/generate-response without an image returns 400', async(t) => {
  // port 0 asks the OS for any free port
  const server = app.listen(0);
  t.after(() => server.close());
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  // a text field but no file
  const body = new FormData();
  body.append('textInput', 'hello');

  const response = await fetch(`http://localhost:${port}/api/generate-response`, {
    method: 'POST',
    body,
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Please select a PNG or JPEG image!' });

})
