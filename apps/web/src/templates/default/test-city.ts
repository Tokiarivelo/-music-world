import type { Template } from '@/templates/generated';
import { NEON_NOCTURNE } from './index';

/**
 * Tests only: the default template's rules under another id, so it is a literal city (`templateIsCity`). The default
 * plate template itself is not one (its buildings stand in its zones, as in the reference image).
 */
export const TEST_CITY: Template = { ...(NEON_NOCTURNE as Template), id: 'neon-test-city' };
