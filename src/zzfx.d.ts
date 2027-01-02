declare module 'zzfx' {
  export const ZZFX: {
    audioContext: AudioContext
    sampleRate: number
    buildSamples(...settings: number[]): number[]
  }
}
