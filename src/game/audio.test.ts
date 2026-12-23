import { describe, expect, it } from "vitest";
import { AudioSynthesizer } from "./AudioSynthesizer";

describe("audio de La Hotte Noire", () => {
  it("borne les volumes separes Musique et Effets et gere la sourdine", () => {
    const audio = new AudioSynthesizer();
    audio.setVolumes(2, -1, true);
    expect(audio.musicVolume).toBe(1);
    expect(audio.sfxVolume).toBe(0);
    expect(audio.muted).toBe(true);
    audio.setVolumes(0.4, 0.6, false);
    expect(audio.musicVolume).toBe(0.4);
    expect(audio.sfxVolume).toBe(0.6);
    expect(audio.muted).toBe(false);
    expect(audio.toggleMute()).toBe(true);
    expect(audio.toggleMute()).toBe(false);
  });

  it("reste inerte sans contexte audio", () => {
    const audio = new AudioSynthesizer();
    expect(() => audio.update()).not.toThrow();
    expect(() => audio.setMuted(true)).not.toThrow();
  });
});
