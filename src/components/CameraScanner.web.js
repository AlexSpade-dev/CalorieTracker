// On web the browser camera can only read QR codes (not food barcodes), so the user types the number instead.
import { View } from 'react-native';
import { C, Icon, T } from './kit';

export default function CameraScanner() {
  return (
    <View style={{ padding: 16, borderRadius: 18, backgroundColor: C.bg, alignItems: 'center' }}>
      <Icon n="photo_camera" s={28} c={C.outline} />
      <T w="bold" s={13} style={{ marginTop: 6 }}>Camera scanning works in the phone app</T>
      <T s={11} c={C.onSurfaceVariant} style={{ textAlign: 'center', marginTop: 2 }}>In the browser, type the number printed under the barcode.</T>
    </View>
  );
}
