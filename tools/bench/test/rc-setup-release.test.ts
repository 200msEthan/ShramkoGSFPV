// The page may not go out before the controller setup program is published: without its size and SHA-256 the page shows
// neither, and its download leads to nothing. RED ON PURPOSE until both are filled in from the published file (tools/rc-setup/README.md,
// Making a release); the lead does that right before the release. The gate `vitest` of the release runs it.
import { expect, it } from 'vitest';
import { RC_SETUP } from '../../../apps/fly/src/devices/rc-setup';

it('the setup program is published: its size and SHA-256 stand in devices/rc-setup.ts', () => {
    expect(RC_SETUP.sha256, 'fill in sha256').toMatch(/^[0-9a-f]{64}$/);
    expect(RC_SETUP.bytes, 'fill in bytes').toBeGreaterThan(100_000);
});
