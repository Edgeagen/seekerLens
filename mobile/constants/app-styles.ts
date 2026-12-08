import { StyleSheet } from 'react-native'
import { designTokens } from './design-tokens'

export const appStyles = StyleSheet.create({
  card: {
    backgroundColor: designTokens.color.surface,
    borderColor: designTokens.color.border,
    borderRadius: designTokens.radius.card,
    borderWidth: 1,
    padding: designTokens.space.lg,
  },
  screen: {
    backgroundColor: designTokens.color.canvas,
    flex: 1,
    gap: designTokens.space.lg,
    paddingHorizontal: designTokens.space.md,
  },
  stack: {
    gap: designTokens.space.sm,
  },
  textDanger: {
    color: designTokens.color.dangerText,
  },
  textSuccess: {
    color: designTokens.color.mint,
  },
  title: {
    color: designTokens.color.textPrimary,
    fontSize: designTokens.font.titleSize,
    fontWeight: 'bold',
  },
})
