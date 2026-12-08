import type { PropsWithChildren } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { designTokens } from '@/constants/design-tokens'

export interface SurfaceProps extends PropsWithChildren {
  style?: StyleProp<ViewStyle>
}

export function Surface({ children, style }: SurfaceProps) {
  return <View style={[styles.surface, style]}>{children}</View>
}

const styles = StyleSheet.create({
  surface: {
    backgroundColor: designTokens.color.surface,
    borderColor: designTokens.color.border,
    borderRadius: designTokens.radius.card,
    borderWidth: 1,
    padding: designTokens.space.lg,
  },
})
