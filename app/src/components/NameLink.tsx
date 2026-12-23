import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

export interface NameLinkProps {
  children: ReactNode;
  /** Opens the person's profile. Without it the name is plain text. */
  onPress?: () => void;
  /** The link's accessible name, e.g. "Arjun's profile, @arjun". */
  label?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

/**
 * A person's name inside a line of text ("**Arjun** Bev'd Horchata", "**arjun** nice pick") that
 * opens their profile, as on Instagram. A nested Text, so it wraps with the sentence: it takes the
 * tap before any Pressable around it (natively the deepest responder wins; on the web
 * react-native-web's Text stops the click from bubbling), so a tap on a name never counts toward a
 * post's double-tap like. A nested Text can't grow a 44pt hit area: wherever one is used, the same
 * profile is also reachable from a full-size target (the avatar beside it).
 */
export function NameLink({ children, onPress, label, style, testID }: NameLinkProps) {
  if (!onPress) {
    return (
      <Text style={style} testID={testID}>
        {children}
      </Text>
    );
  }
  return (
    <Text onPress={onPress} accessibilityRole="link" accessibilityLabel={label} style={style} testID={testID}>
      {children}
    </Text>
  );
}
