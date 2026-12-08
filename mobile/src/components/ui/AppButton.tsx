import { useState } from 'react'
import {
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { designTokens } from '@/constants/design-tokens'
import { useReducedMotion } from '@/src/theme/useReducedMotion'

export interface AppButtonProps {
  title: string
  onPress: PressableProps['onPress']
  variant?: 'primary' | 'secondary'
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  textStyle?: StyleProp<TextStyle>
}

export function AppButton({ title, onPress, variant = 'primary', disabled = false, style, textStyle }: AppButtonProps) {
  const [focused, setFocused] = useState(false)
  const reducedMotion = useReducedMotion()

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onBlur={() => setFocused(false)}
      onFocus={() => setFocused(true)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' ? styles.primary : styles.secondary,
        focused && styles.focused,
        pressed && (reducedMotion ? styles.reducedPressed : styles.pressed),
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text style={[styles.label, variant === 'primary' ? styles.primaryLabel : styles.secondaryLabel, textStyle]}>
        {title}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderRadius: designTokens.radius.button,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: designTokens.touchTarget.minimum,
    paddingHorizontal: designTokens.space.lg,
  },
  primary: {
    backgroundColor: designTokens.color.mint,
    borderColor: designTokens.color.mint,
  },
  secondary: {
    backgroundColor: designTokens.color.surface,
    borderColor: designTokens.color.borderStrong,
  },
  focused: {
    borderColor: designTokens.color.focus,
    borderWidth: 2,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ translateY: 1 }],
  },
  reducedPressed: { opacity: 0.82 },
  disabled: {
    opacity: 0.45,
  },
  label: {
    fontFamily: designTokens.font.sansNative,
    fontSize: designTokens.font.bodySize,
    fontWeight: '600',
  },
  primaryLabel: {
    color: designTokens.color.textOnAccent,
  },
  secondaryLabel: {
    color: designTokens.color.textPrimary,
  },
})
