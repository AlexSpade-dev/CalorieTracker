import fs from 'fs';
import path from 'path';

const app = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'app.json'), 'utf8')).expo;

// Decision: the app never records audio (expo-audio is only used to play a chime), so no microphone permission.
describe('app permissions', () => {
  const asked = (app.android && app.android.permissions) || [];
  const blocked = (app.android && app.android.blockedPermissions) || [];

  test('the app does not request the microphone on Android', () => {
    expect(asked).not.toContain('android.permission.RECORD_AUDIO');
  });
  test('the microphone permission is explicitly blocked in the build', () => {
    expect(blocked).toContain('android.permission.RECORD_AUDIO');
  });
  test('the audio plugin has microphone access switched off (covers iOS)', () => {
    const plugin = app.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-audio');
    expect(plugin).toBeTruthy();
    expect(plugin[1].microphonePermission).toBe(false);
  });
  test('the camera (for barcode scanning) is allowed but does not bring the microphone with it', () => {
    const plugin = app.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-camera');
    expect(plugin).toBeTruthy();
    expect(plugin[1].cameraPermission.length).toBeGreaterThan(10);
    expect(plugin[1].microphonePermission).toBe(false);
    expect(plugin[1].recordAudioAndroid).toBe(false);
  });
  test('no permission is listed twice', () => {
    expect(new Set(asked).size).toBe(asked.length);
  });
});
