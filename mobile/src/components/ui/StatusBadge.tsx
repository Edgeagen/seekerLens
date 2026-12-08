import { StyleSheet, Text, View } from 'react-native'
import { designTokens } from '@/constants/design-tokens'

export type StatusVariant = 'safe' | 'caution' | 'highRisk'

export function StatusBadge({ status }: { status: StatusVariant }) {
  const token = designTokens.status[status]

  return (
    <View
      accessibilityLabel={token.label}
      accessibilityRole="text"
      style={[statusStyles.badge, { backgroundColor: token.background }]}
    >
      <Text style={[statusStyles.label, { color: token.foreground }]}>{token.label}</Text>
    </View>
  )
}

const statusStyles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: designTokens.radius.pill,
    paddingHorizontal: designTokens.space.md,
    paddingVertical: designTokens.space.sm,
  },
  label: {
    fontFamily: designTokens.font.sansNative,
    fontSize: designTokens.font.captionSize,
    fontWeight: '700',
    letterSpacing: 0.35,
  },
})
