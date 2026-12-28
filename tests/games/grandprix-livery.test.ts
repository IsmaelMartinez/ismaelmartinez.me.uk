import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { liveries } from '../../src/games/grandprix/gl/livery';
import { TEAMS } from '../../src/games/grandprix/teams';

/** A field of these cars, a sheet of which is only a name here, and what was painted and let go of along the way. */
function shop() {
  const painted: string[] = [];
  const gone: string[] = [];
  const paint = (team: { code: string }, number: number, size: number): THREE.Texture => {
    const t = new THREE.Texture();
    t.name = `${team.code}${number}/${size}`;
    t.addEventListener('dispose', () => gone.push(t.name));
    painted.push(t.name);
    return t;
  };
  return { painted, gone, field: (owner: object, ...cars: [keyof typeof TEAMS, number, number][]) => liveries(owner, cars.map(([team, number, size]) => ({ team: TEAMS[team], number, size })), paint) };
}

describe('the paint of a field', () => {
  it('is worn again at the next circuit by whoever is there again', () => {
    const { painted, gone, field } = shop();
    const card = {};
    const before = field(card, ['albion', 1, 1024], ['albion', 2, 512], ['didcot', 3, 512]);
    expect(field(card, ['didcot', 3, 512], ['albion', 1, 1024], ['albion', 2, 512])).toEqual([before[2], before[0], before[1]]);
    expect(painted).toHaveLength(3);
    expect(gone).toEqual([]);
  });
  it('is let go of before another is painted, so that there is never more than one field of it', () => {
    const { painted, gone, field } = shop();
    const card = {};
    field(card, ['albion', 1, 1024], ['didcot', 3, 512]);
    // The player changes seats, and with them which car is painted finely and which has whose number.
    field(card, ['albion', 1, 512], ['didcot', 3, 1024]);
    expect(gone).toEqual(['ALB1/1024', 'DID3/512']);
    expect(painted).toEqual(['ALB1/1024', 'DID3/512', 'ALB1/512', 'DID3/1024']);
    field(card, ['albion', 7, 512], ['didcot', 3, 1024]);
    expect(gone.slice(2)).toEqual(['ALB1/512']);
  });
  it('is painted anew for a card that has none of it', () => {
    const { painted, field } = shop();
    const [first] = field({}, ['albion', 1, 512]);
    expect(field({}, ['albion', 1, 512])[0]).not.toBe(first);
    expect(painted).toHaveLength(2);
  });
});
