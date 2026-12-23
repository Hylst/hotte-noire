import { describe, expect, it } from 'vitest';
import { stickToKeys } from './Input';

describe('stickToKeys', () => {
  it('ne produit aucune touche dans la zone morte', () => {
    expect(stickToKeys(0, 0)).toEqual([]);
    expect(stickToKeys(0.2, -0.2)).toEqual([]);
  });

  it('mappe les quatre directions', () => {
    expect(stickToKeys(0, -1)).toEqual(['KeyW']);
    expect(stickToKeys(0, 1)).toEqual(['KeyS']);
    expect(stickToKeys(-1, 0)).toEqual(['KeyA']);
    expect(stickToKeys(1, 0)).toEqual(['KeyD']);
  });

  it('combine les diagonales', () => {
    expect(stickToKeys(0.8, -0.8)).toEqual(['KeyW', 'KeyD']);
    expect(stickToKeys(-0.8, 0.8)).toEqual(['KeyS', 'KeyA']);
  });

  it('respecte une zone morte personnalisee', () => {
    expect(stickToKeys(0.5, 0, 0.6)).toEqual([]);
    expect(stickToKeys(0.5, 0, 0.4)).toEqual(['KeyD']);
  });
});
