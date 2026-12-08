import { useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { designTokens } from '@/constants/design-tokens'

const COINGECKO_URL = 'https://www.coingecko.com'

export interface CoinGeckoAttributionProps {
  variant?: 'compact' | 'full'
}

export function CoinGeckoAttribution({ variant = 'compact' }: CoinGeckoAttributionProps) {
  const [focused, setFocused] = useState(false)

  async function openCoinGecko() {
    try {
      await Linking.openURL(COINGECKO_URL)
    } catch {
      // Attribution remains readable if the device cannot open external links.
    }
  }

  return (
    <View style={[styles.container, variant === 'full' && styles.fullContainer]}>
      <Text style={styles.label}>Data powered by</Text>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="CoinGecko website"
        onBlur={() => setFocused(false)}
        onFocus={() => setFocused(true)}
        onPress={() => void openCoinGecko()}
        style={({ pressed }) => [styles.linkTarget, focused && styles.focused, pressed && styles.pressed]}
      >
        <Text style={styles.link}>CoinGecko API</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  fullContainer: {
    alignItems: 'flex-start',
    flexDirection: 'column',
    gap: 2,
  },
  label: {
    color: designTokens.color.textSecondary,
    fontSize: designTokens.font.captionSize,
  },
  link: {
    color: designTokens.color.textSecondary,
    fontSize: designTokens.font.captionSize,
    textDecorationLine: 'underline',
  },
  linkTarget: {
    borderColor: 'transparent',
    borderRadius: designTokens.radius.input,
    borderWidth: 1,
    minHeight: designTokens.touchTarget.minimum,
    justifyContent: 'center',
    paddingHorizontal: designTokens.space.xs,
  },
  focused: {
    borderColor: designTokens.color.focus,
  },
  pressed: {
    opacity: 0.82,
  },
})
