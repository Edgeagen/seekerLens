import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'

const COINGECKO_URL = 'https://www.coingecko.com'

export interface CoinGeckoAttributionProps {
  variant?: 'compact' | 'full'
}

export function CoinGeckoAttribution({ variant = 'compact' }: CoinGeckoAttributionProps) {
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
        onPress={() => void openCoinGecko()}
        style={styles.linkTarget}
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
    color: '#64748B',
    fontSize: 12,
  },
  link: {
    color: '#94A3B8',
    fontSize: 12,
    textDecorationLine: 'underline',
  },
  linkTarget: {
    minHeight: 48,
    justifyContent: 'center',
  },
})
