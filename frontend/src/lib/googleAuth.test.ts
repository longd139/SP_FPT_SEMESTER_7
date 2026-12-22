import test from 'node:test';
import assert from 'node:assert/strict';
import { googleSignInOptions, googleCallbackError } from './googleAuth.ts';

test('Google returns to the fixed callback on the current deployment', () => {
  for (const origin of ['https://sp-fpt-semester-7.vercel.app', 'http://localhost:5173']) {
    const options = googleSignInOptions(origin);
    assert.equal(options.provider, 'google');
    assert.equal(options.options.redirectTo, `${origin}/auth/callback`);
    assert.equal(options.options.queryParams.prompt, 'select_account');
  }
});

test('callback recognizes provider cancellation in query or fragment', () => {
  assert.match(googleCallbackError('?error=access_denied', '')!, /hủy/);
  assert.match(googleCallbackError('', '#error=access_denied')!, /hủy/);
});

test('provider error text is not echoed into the UI and tokens are not treated as errors', () => {
  const message = googleCallbackError('', '#error=server_error&error_description=private-provider-details');
  assert(message && !message.includes('private-provider-details'));
  assert(googleCallbackError('?error_code=invalid_request', ''));
  assert.equal(googleCallbackError('', '#access_token=example&refresh_token=example'), null);
  assert.equal(googleCallbackError('', ''), null);
});
