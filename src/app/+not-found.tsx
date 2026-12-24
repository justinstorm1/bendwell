import { Button } from '@/components/button/button'
import { useColors } from '@/hooks/use-colors'
import { router, Stack } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Text, View } from 'react-native'

/** Where a bendwell:// link that matches no screen lands. */
export default function NotFoundScreen() {
  const colors = useColors()

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View className='flex-1 items-center justify-center gap-6 bg-background px-6'>
        <SymbolView name={{ ios: 'questionmark.circle', android: 'help' }} size={52} tintColor={colors.primary} />
        <View className='max-w-[320px] gap-2'>
          <Text accessibilityRole='header' className='text-center text-2xl font-bold text-foreground'>
            This page missed a day
          </Text>
          <Text className='text-center text-base text-muted'>We couldn’t find it. The link may be old or mistyped.</Text>
        </View>
        <Button onPress={() => router.replace('/')}>Back to Bendwell</Button>
      </View>
    </>
  )
}
