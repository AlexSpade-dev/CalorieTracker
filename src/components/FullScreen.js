import { Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C, Icon, Row, T } from './kit';

// Full-screen page that slides up over the app (used by Inquiry and the Admin dashboard)
export default function FullScreen({ visible, onClose, title, subtitle, onRefresh, children }) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <SafeAreaView edges={['top']} style={{ backgroundColor: C.bg }}>
          <Row style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close"
              style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: C.surface, borderWidth: 1, borderColor: 'rgba(62,72,79,0.45)', alignItems: 'center', justifyContent: 'center' }}>
              <Icon n="arrow_back" s={20} c={C.primary} />
            </Pressable>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <T w="extrabold" s={20} style={{ letterSpacing: -0.4 }}>{title}</T>
              {subtitle ? <T s={11} c={C.onSurfaceVariant}>{subtitle}</T> : null}
            </View>
            {onRefresh ? (
              <Pressable onPress={onRefresh} hitSlop={10} accessibilityLabel="Refresh"
                style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: C.surface, borderWidth: 1, borderColor: 'rgba(62,72,79,0.45)', alignItems: 'center', justifyContent: 'center' }}>
                <Icon n="refresh" s={20} c={C.primary} />
              </Pressable>
            ) : null}
          </Row>
        </SafeAreaView>
        {children}
      </View>
    </Modal>
  );
}
