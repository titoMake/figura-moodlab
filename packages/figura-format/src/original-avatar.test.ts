import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseBbmodel, serializeBbmodel } from './index.js';

const file = new URL('../../../apps/web/public/models/COPYBaseModel.bbmodel', import.meta.url);

describe('approved original avatar', () => {
  it('keeps the approved source bytes and full model structure', () => {
    const bytes = readFileSync(file);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('70de2212afdf2c0957c9990d36de1f64d2393c7330710920d03e25788be58990');
    const parsed = parseBbmodel(bytes.toString('utf8'));
    expect(parsed.model.elements).toHaveLength(340);
    expect(parsed.model.bones).toHaveLength(164);
    expect(parsed.model.textures).toHaveLength(51);
    expect(parsed.document.clips).toHaveLength(18);
    expect(parsed.model.textures.every((t) => t.source.startsWith('data:image/png;base64,'))).toBe(true);
    for (const clip of parsed.document.clips) {
      expect(Object.keys(clip.animators).every((id) => Boolean(parsed.model.bonesByUuid[id]))).toBe(true);
    }
    const result = serializeBbmodel(parsed.document, parsed.raw);
    expect(result.preservedClips).toBe(18);
    expect(result.json).toEqual(parsed.raw);
  });
});
