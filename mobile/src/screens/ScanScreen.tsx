/** P-1: join the Mac by scanning the QR code in the Demo View (fallback: type the IP). */
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseHostInput } from '../../../shared/protocol';
import { C, R } from '../theme';

interface Props {
  onFound: (host: string, port: number) => void;
}

export function ScanScreen({ onFound }: Props) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  const onScan = (r: BarcodeScanningResult) => {
    if (handled.current) return;
    const parsed = parseHostInput(r.data);
    if (!parsed || !/^classsense:\/\//i.test(r.data.trim())) {
      setError('That is not a ClassSense code.');
      return;
    }
    handled.current = true;
    onFound(parsed.host, parsed.port);
  };

  const submit = () => {
    const parsed = parseHostInput(text);
    if (!parsed) {
      setError('Enter the address shown on the Mac, e.g. 172.20.10.2');
      return;
    }
    onFound(parsed.host, parsed.port);
  };

  const showCamera = !manual && permission?.granted;

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <Text style={styles.title}>Connect to Mac</Text>
      <Text style={styles.subtitle}>
        {manual ? 'Type the address shown under the QR code on the Mac.' : 'Point the camera at the QR code on the Mac.'}
      </Text>

      {showCamera && (
        <View style={styles.cameraWrap}>
          <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
          <View style={styles.reticle} pointerEvents="none" />
        </View>
      )}

      {!manual && permission && !permission.granted && (
        <View style={styles.center}>
          <SymbolView name="camera.fill" size={56} tintColor={C.label2} />
          <Text style={styles.body}>ClassSense uses the camera only to read the QR code.</Text>
          <Pressable style={styles.primary} onPress={requestPermission} accessibilityRole="button">
            <Text style={styles.primaryText}>Allow Camera</Text>
          </Pressable>
        </View>
      )}

      {manual && (
        <View style={styles.manual}>
          <TextInput
            value={text}
            onChangeText={(t) => {
              setText(t);
              setError(null);
            }}
            placeholder="172.20.10.2:8787"
            placeholderTextColor={C.label3}
            style={styles.input}
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          <Pressable style={styles.primary} onPress={submit} accessibilityRole="button">
            <Text style={styles.primaryText}>Connect</Text>
          </Pressable>
        </View>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      <Pressable
        onPress={() => {
          setManual((m) => !m);
          setError(null);
          handled.current = false;
        }}
        style={styles.link}
        accessibilityRole="button"
      >
        <Text style={styles.linkText}>{manual ? 'Scan QR Code Instead' : 'Enter Address Manually'}</Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 20 },
  title: { color: C.label, fontSize: 34, fontWeight: '700', letterSpacing: 0.4 },
  subtitle: { color: C.label2, fontSize: 17, marginTop: 6, marginBottom: 20, lineHeight: 22 },
  cameraWrap: { flex: 1, borderRadius: R.card, overflow: 'hidden', backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  reticle: { width: 220, height: 220, borderRadius: 28, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, paddingHorizontal: 16 },
  body: { color: C.label2, fontSize: 17, textAlign: 'center', lineHeight: 23 },
  manual: { gap: 14 },
  input: {
    height: 56,
    borderRadius: 14,
    backgroundColor: C.card,
    color: C.label,
    fontSize: 22,
    paddingHorizontal: 16,
    fontVariant: ['tabular-nums'],
  },
  primary: { height: 56, borderRadius: R.button, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', paddingHorizontal: 24 },
  primaryText: { color: '#fff', fontSize: 19, fontWeight: '600' },
  error: { color: C.orange, fontSize: 16, marginTop: 14, textAlign: 'center' },
  link: { paddingVertical: 18, alignItems: 'center' },
  linkText: { color: C.blue, fontSize: 17 },
});
