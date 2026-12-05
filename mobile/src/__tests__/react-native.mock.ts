// Minimal stand-in for react-native so the phone link can be tested in Node.
export const vibrateCalls: number[] = [];
export const Vibration = { vibrate: () => vibrateCalls.push(Date.now()) };
export const Platform = { OS: 'ios', Version: '18.0' };
