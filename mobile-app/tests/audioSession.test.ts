import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('expo-audio', () => ({ setAudioModeAsync: jest.fn(() => Promise.resolve()) }));

type AudioSession = typeof import('@/services/audioSession');

function load(): { session: AudioSession; setAudioModeAsync: jest.Mock } {
  let session!: AudioSession;
  jest.isolateModules(() => {
    session = require('@/services/audioSession');
  });
  const { setAudioModeAsync } = require('expo-audio') as { setAudioModeAsync: jest.Mock };
  return { session, setAudioModeAsync };
}

describe('audio session', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('keeps the microphone on when an alert plays while listening', async () => {
    const { session, setAudioModeAsync } = load();
    await session.setAudioMode({ recording: true });
    await session.ensureAlertAudioMode();
    for (const [mode] of setAudioModeAsync.mock.calls) {
      expect(mode).toEqual({ playsInSilentMode: true, allowsRecording: true });
    }
  });

  it('lets alerts play with the mute switch on before listening starts', async () => {
    const { session, setAudioModeAsync } = load();
    await session.ensureAlertAudioMode();
    expect(setAudioModeAsync).toHaveBeenCalledWith({ playsInSilentMode: true, allowsRecording: false });
  });

  it('still plays alerts in silent mode after listening stops', async () => {
    const { session, setAudioModeAsync } = load();
    await session.setAudioMode({ recording: false });
    expect(setAudioModeAsync).toHaveBeenLastCalledWith({ playsInSilentMode: true, allowsRecording: false });
  });
});
