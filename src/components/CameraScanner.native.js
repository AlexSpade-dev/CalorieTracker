// Phone camera that reads food barcodes. Needs:  npx expo install expo-camera
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef } from 'react';
import { Linking, View } from 'react-native';
import { C, CTA, Icon, T } from './kit';

export default function CameraScanner({ active, onScanned, height = 240 }) {
  const [perm, ask] = useCameraPermissions();
  const done = useRef(false);
  useEffect(() => { if (active) done.current = false; }, [active]);

  if (!perm) return <View style={{ height }} />;
  if (!perm.granted) {
    return (
      <View style={{ height, borderRadius: 18, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 18 }}>
        <Icon n="photo_camera" s={30} c={C.outline} />
        <T w="bold" s={14} style={{ marginTop: 8 }}>Camera access needed</T>
        <T s={11} c={C.onSurfaceVariant} style={{ textAlign: 'center', marginVertical: 8 }}>Allow the camera to scan barcodes, or type the number below.</T>
        <CTA title={perm.canAskAgain ? 'Allow camera' : 'Open settings'} icon={null} onPress={() => (perm.canAskAgain ? ask() : Linking.openSettings())} style={{ height: 42, alignSelf: 'stretch' }} />
      </View>
    );
  }
  return (
    <View style={{ height, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={active ? ({ data }) => { if (done.current) return; done.current = true; onScanned(data); } : undefined}
      />
      <View pointerEvents="none" style={{ position: 'absolute', left: '12%', right: '12%', top: '28%', bottom: '28%', borderWidth: 2, borderColor: C.primary, borderRadius: 12 }} />
    </View>
  );
}
