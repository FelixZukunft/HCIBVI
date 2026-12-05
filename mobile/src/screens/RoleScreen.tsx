/** P-1: choose which pocket this phone is in. */
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Role } from '../../../shared/protocol';
import { C, R } from '../theme';

interface Props {
  host: string;
  onChoose: (role: Role) => void;
  onBack: () => void;
}

export function RoleScreen({ host, onChoose, onBack }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <Text style={styles.title}>Which pocket?</Text>
      <Text style={styles.subtitle}>This phone will buzz for students on that side.</Text>

      <View style={styles.choices}>
        {(['LEFT', 'RIGHT'] as Role[]).map((r) => (
          <Pressable
            key={r}
            onPress={() => onChoose(r)}
            style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={r === 'LEFT' ? 'Left pocket' : 'Right pocket'}
          >
            <SymbolView name={r === 'LEFT' ? 'arrow.left' : 'arrow.right'} size={44} weight="semibold" tintColor={C.blue} />
            <Text style={styles.choiceText}>{r === 'LEFT' ? 'Left' : 'Right'}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable onPress={onBack} style={styles.link} accessibilityRole="button">
        <Text style={styles.muted}>Mac {host}</Text>
        <Text style={styles.linkText}>Change</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 20 },
  title: { color: C.label, fontSize: 34, fontWeight: '700', letterSpacing: 0.4 },
  subtitle: { color: C.label2, fontSize: 17, marginTop: 6, lineHeight: 22 },
  choices: { flex: 1, flexDirection: 'row', gap: 14, marginVertical: 28 },
  choice: { flex: 1, borderRadius: R.card + 4, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', gap: 16 },
  pressed: { backgroundColor: C.card2, transform: [{ scale: 0.98 }] },
  choiceText: { color: C.label, fontSize: 34, fontWeight: '700' },
  link: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 12 },
  muted: { color: C.label2, fontSize: 16 },
  linkText: { color: C.blue, fontSize: 16 },
});
